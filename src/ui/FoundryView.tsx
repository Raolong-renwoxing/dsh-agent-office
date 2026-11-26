import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FoundryAudio } from '../engine/audio.ts';
import { ROLE_COSTUMES } from '../engine/pixel/palette.ts';
import { buildCharacterVolume } from '../engine/voxel/models.ts';
import { hexToAbgr } from '../engine/voxel/oklab.ts';
import { projectVoxelVolume, VoxelFrameBuffer } from '../engine/voxel/rasterizer.ts';
import { VoxelGuildEngine } from '../engine/voxel/renderer.ts';
import { foldFoundryState } from '../shared/fold.ts';
import type {
  AgentBotState,
  BotPhase,
  FoundryEvent,
  InspectorSelection,
  LiveStreamPulse,
  SessionSummaryItem,
} from '../shared/types.ts';
import { acquireFoundryStyles } from './styles.ts';

export interface PendingApprovalView {
  readonly toolName: string;
  readonly reason?: string;
  readonly commandPreview?: string;
  readonly riskLevel?: 'low' | 'medium' | 'high';
}

export interface FoundryViewProps {
  theme: 'dark' | 'light';
  sessions: readonly SessionSummaryItem[];
  activeSessionId: string;
  activeSessionTitle?: string;
  events: readonly FoundryEvent[];
  livePulse: LiveStreamPulse | null;
  pendingApproval?: PendingApprovalView | null;
  onSelectSession: (sessionId: string) => void;
  onBackToChat?: () => void;
  onToggleTheme?: () => void;
}

const PHASE_CN: Record<BotPhase, string> = {
  idle: '自由休整中',
  thinking: '深度思考中',
  streaming: '流式输出中',
  tooling: '任务执行中',
  awaiting_approval: '门禁等待审批',
  compacting: '记忆压缩中',
  retrying: '请求重试中',
  error: '运行异常',
  completed: '迭代已达成',
};

function formatElapsed(startedAt: number, nowMs: number): string {
  const sec = Math.max(0.1, (nowMs - startedAt) / 1000);
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}m${s}s`;
}

function PixelPortrait({ bot, theme }: { bot: AgentBotState; theme: 'dark' | 'light' }): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cvs = ref.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    const roleIndex = bot.isMain ? 0 : ((bot.colorIndex - 1) % (ROLE_COSTUMES.length - 1)) + 1;
    const pose = bot.phase === 'tooling' || bot.phase === 'streaming' ? 'work' : bot.phase === 'completed' ? 'cheer' : 'idle';
    const vol = buildCharacterVolume(roleIndex, pose, 0);
    const stamp = projectVoxelVolume(vol, -0.42, 0.48, theme, -0.46, -0.54, 0.72, 0, 2);
    const fb = new VoxelFrameBuffer(stamp.w + 4, stamp.h + 4);
    fb.clear(0);
    fb.blitStamp(stamp, Math.floor((stamp.w + 4) / 2), stamp.anchorY + 2, 0, 10);
    fb.applyDepthOutlineAndCrease(hexToAbgr('#120d1d'), 11.5);

    const tmp = document.createElement('canvas');
    tmp.width = fb.width;
    tmp.height = fb.height;
    tmp.getContext('2d')?.putImageData(fb.imageData, 0, 0);

    ctx.clearRect(0, 0, cvs.width, cvs.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const scale = Math.min(cvs.width / fb.width, cvs.height / fb.height) * 1.06;
    const dw = Math.round(fb.width * scale);
    const dh = Math.round(fb.height * scale);
    ctx.drawImage(tmp, 0, 0, fb.width, fb.height, Math.round((cvs.width - dw) / 2), Math.round((cvs.height - dh) / 2), dw, dh);
  }, [bot.id, bot.isMain, bot.colorIndex, bot.phase, theme]);

  return <canvas ref={ref} width={92} height={92} style={{ width: 46, height: 46 }} />;
}

export function FoundryView(props: FoundryViewProps): React.JSX.Element {
  const {
    theme,
    sessions,
    activeSessionId,
    activeSessionTitle,
    events,
    livePulse,
    pendingApproval,
    onSelectSession,
    onBackToChat,
    onToggleTheme,
  } = props;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<VoxelGuildEngine | null>(null);
  const audioRef = useRef<FoundryAudio | null>(null);

  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('dsh-agent-foundry:muted') === '1';
    } catch {
      return false;
    }
  });
  const [selection, setSelection] = useState<InspectorSelection | null>(null);
  const [questExpanded, setQuestExpanded] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [draggingVox, setDraggingVox] = useState<boolean>(false);
  const [qualityMode, setQualityMode] = useState<'1080p' | '540p'>('1080p');

  useEffect(() => acquireFoundryStyles(), []);

  useEffect(() => {
    setSelection(null);
  }, [activeSessionId]);

  // Esc closes contextual entity card cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelection(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const snapshot = useMemo(
    () =>
      foldFoundryState(events, {
        sessionId: activeSessionId,
        title: activeSessionTitle,
        livePulse: livePulse && livePulse.sessionId === activeSessionId ? livePulse : null,
      }),
    [events, activeSessionId, activeSessionTitle, livePulse],
  );

  // Tick elapsed durations smoothly only while inspecting an entity with in-flight tools
  useEffect(() => {
    if (!selection || snapshot.activeFlights.length === 0) return;
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [selection, snapshot.activeFlights.length]);

  // Mount pure-CPU 360° 3D Voxel Diorama Engine (zero GPU dependency!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const audio = new FoundryAudio();
    audio.setMuted(muted);
    audioRef.current = audio;

    const engine = new VoxelGuildEngine(canvas, {
      theme,
      audio,
      onSelect: (sel) => setSelection(sel),
      onAmbientInteract: (kind) => {
        if (kind === 'toggle_lamp') onToggleTheme?.();
      },
      onQualityModeChange: (mode) => setQualityMode(mode),
    });
    engineRef.current = engine;
    engine.setSnapshot(snapshot);
    engine.setLivePulse(livePulse);

    return () => {
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    engineRef.current?.setSnapshot(snapshot);
  }, [snapshot]);

  useEffect(() => {
    engineRef.current?.setLivePulse(livePulse);
  }, [livePulse]);

  useEffect(() => {
    engineRef.current?.setSelection(selection);
  }, [selection]);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('dsh-agent-foundry:muted', muted ? '1' : '0');
      }
    } catch {
      // ignore storage failure
    }
  }, [muted]);

  const effectiveApproval: PendingApprovalView | null = useMemo(() => {
    if (pendingApproval) return pendingApproval;
    if (snapshot.approvalGate.pending) {
      return {
        toolName: snapshot.approvalGate.toolName || '高危操作',
        reason: snapshot.approvalGate.reason,
        commandPreview: snapshot.approvalGate.commandPreview,
        riskLevel: snapshot.approvalGate.riskLevel,
      };
    }
    return null;
  }, [pendingApproval, snapshot.approvalGate]);

  const activeBotCount = snapshot.bots.filter((b) => !b.exited).length;
  const inFlightCount = snapshot.activeFlights.length;
  const contextPct = Math.round(snapshot.compaction.contextPressure * 100);
  const statusKind = effectiveApproval ? 'approval' : snapshot.isRunning ? 'running' : 'idle';
  const statusLabel = effectiveApproval ? '等待审批' : snapshot.isRunning ? '实时运转中' : '工作室待命';

  const selectedBot =
    selection?.kind === 'bot' ? snapshot.bots.find((b) => b.id === selection.id) ?? snapshot.bots[0] : null;
  const selectedSector =
    selection?.kind === 'station' && selection.id.startsWith('sector:')
      ? snapshot.sectors.find((s) => `sector:${s.key}` === selection.id)
      : null;
  const selectedPortal =
    selection?.kind === 'station' && !selection.id.startsWith('sector:') && selection.id !== 'station:quest' && selection.id !== 'station:job'
      ? snapshot.portals.find((p) => p.id === selection.id)
      : null;

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      if (!draggingVox) setDraggingVox(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) setDraggingVox(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDraggingVox(false);
    const file = Array.from(e.dataTransfer?.files ?? []).find((f) => f.name.toLowerCase().endsWith('.vox'));
    if (!file) return;
    void file.arrayBuffer().then((buf) => {
      engineRef.current?.loadCustomVoxFile(file.name, new Uint8Array(buf));
    });
  };

  return (
    <div
      className="af-root"
      data-theme={theme}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <canvas ref={canvasRef} className="af-canvas" />
      {draggingVox && (
        <div className="af-drop-overlay">松开鼠标即可载入 MagicaVoxel (.vox) 3D 体素摆件 ✦</div>
      )}

      <div className="af-hud">
        {/* Top-Left: Dynamic Guild Capsule */}
        <div className="af-tl">
          <div className="af-capsule">
            <span className="af-status-badge">
              <span className={`af-dot ${statusKind}`} />
              <span>{statusLabel}</span>
            </span>

            <span className="af-sep" />

            {sessions.length > 1 ? (
              <div className="af-session-wrap">
                <select
                  className="af-session-select"
                  value={activeSessionId}
                  onChange={(e) => onSelectSession(e.target.value)}
                  aria-label="切换实时会话"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.status === 'running' ? '● ' : s.status === 'awaiting_approval' ? '▲ ' : '○ '}
                      {s.title}
                    </option>
                  ))}
                </select>
                <span className="af-session-caret">▾</span>
              </div>
            ) : (
              <span className="af-session-title" title={snapshot.title}>
                {snapshot.title}
              </span>
            )}

            <span className="af-sep" />

            <div className="af-metrics">
              <span className="af-metric" title="工作室当前活跃智能体">
                成员 <strong>{activeBotCount}</strong>
              </span>
              <span className={`af-metric${inFlightCount > 0 ? ' hot' : ''}`} title="实时在途工具调用">
                工具 <strong>{inFlightCount}</strong>
              </span>
              <span className="af-metric" title="实时上下文占用率">
                <span>记忆</span>
                <span className="af-gauge">
                  <span
                    className={`af-gauge-fill${contextPct >= 75 ? ' warn' : ''}`}
                    style={{ width: `${Math.min(100, Math.max(4, contextPct))}%` }}
                  />
                </span>
                <strong>{contextPct}%</strong>
              </span>
            </div>
          </div>

          {/* Real-time live activity headline whisper */}
          {snapshot.isRunning && (
            <div className="af-headline-pill" title={snapshot.lastHeadline}>
              <span>{snapshot.lastHeadline}</span>
            </div>
          )}

          {/* Real Approval Pending light indicator -> jumps back to DSH chat */}
          {effectiveApproval && (
            <button
              type="button"
              className="af-approval-chip"
              onClick={() => (onBackToChat ? onBackToChat() : setSelection({ kind: 'gate' }))}
            >
              <span>⚠ 安全闸机待审批 · {effectiveApproval.toolName}</span>
              {onBackToChat && <span style={{ opacity: 0.85 }}>前往对话 ↗</span>}
            </button>
          )}
        </div>

        {/* Top-Right: Minimal Utility Micro-Pills + Auto-Appearing Live Quest Scroll */}
        <div className="af-tr">
          <div className="af-util-row">
            <button
              type="button"
              className="af-icon-btn"
              onClick={() => setMuted((m) => !m)}
              title={muted ? '开启工坊音效' : '静音'}
              aria-label={muted ? '开启工坊音效' : '静音'}
            >
              {muted ? '🔇' : '🔊'}
            </button>
            {onToggleTheme && (
              <button
                type="button"
                className="af-icon-btn"
                onClick={onToggleTheme}
                title={theme === 'dark' ? '切换暖阳白昼光影' : '切换暖灯夜色光影'}
                aria-label="切换光影"
              >
                {theme === 'dark' ? '☀️' : '🌙'}
              </button>
            )}
            {onBackToChat && (
              <button type="button" className="af-icon-btn" onClick={onBackToChat} title="返回 DSH 对话">
                <span>💬 返回对话</span>
              </button>
            )}
          </div>

          {/* Live Sprint Board — strictly bound 1:1 to real `todo/write` & `team/task` */}
          {snapshot.questItems.length > 0 && snapshot.todoProgress && (
            <div className="af-quest-card">
              <div className="af-quest-head" onClick={() => setQuestExpanded((v) => !v)}>
                <span className="af-quest-title">
                  <span>Sprint 进度</span>
                </span>
                <span className="af-quest-ratio">
                  {snapshot.todoProgress.done}/{snapshot.todoProgress.total} {questExpanded ? '▾' : '▸'}
                </span>
              </div>
              <div className="af-quest-bar">
                <div
                  className="af-quest-bar-fill"
                  style={{
                    width: `${Math.round((snapshot.todoProgress.done / Math.max(1, snapshot.todoProgress.total)) * 100)}%`,
                  }}
                />
              </div>
              {questExpanded && (
                <div className="af-quest-list">
                  {snapshot.questItems.map((item) => (
                    <div key={item.id} className={`af-quest-item ${item.status}`}>
                      <span className={`af-quest-icon ${item.status}`}>
                        {item.status === 'completed' ? '✓' : item.status === 'in_progress' ? '◉' : '○'}
                      </span>
                      <span className="af-quest-text">{item.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom-Left: Read-Only Live Entity Inspect Card */}
        {selection && (
          <div className="af-entity-card" role="dialog" aria-label="实况检视">
            {selection.kind === 'bot' && selectedBot && (
              <>
                <div className="af-entity-head">
                  <div className="af-portrait-box">
                    <PixelPortrait bot={selectedBot} theme={theme} />
                  </div>
                  <div className="af-entity-meta">
                    <div className="af-entity-name">
                      <span>{selectedBot.label}</span>
                      <span className={`af-tag ${selectedBot.phase === 'error' ? 'coral' : selectedBot.phase === 'tooling' ? 'emerald' : 'gold'}`}>
                        {PHASE_CN[selectedBot.phase]}
                      </span>
                    </div>
                    <div className="af-entity-sub">
                      {selectedBot.role}
                      {selectedBot.model ? ` · ${selectedBot.model}` : ''}
                    </div>
                  </div>
                  <button type="button" className="af-close-btn" onClick={() => setSelection(null)} aria-label="关闭">
                    ×
                  </button>
                </div>

                {selectedBot.activeTools.length > 0 && (
                  <div>
                    <div className="af-section-label">当前锁定工站任务</div>
                    <div className="af-flight-list">
                      {selectedBot.activeTools.map((f) => (
                        <div key={f.callId} className="af-flight-row">
                          <span className="af-flight-name" title={f.filePath || f.argsPreview || f.toolName}>
                            {f.toolName}
                            {f.filePath ? ` · ${f.filePath.split(/[/\\]/).pop()}` : ''}
                          </span>
                          <span className="af-flight-meta">{formatElapsed(f.startedAt, nowMs)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedBot.lastThoughtSnippet && (
                  <div>
                    <div className="af-section-label">实时思绪脉搏</div>
                    <div className="af-quote">{selectedBot.lastThoughtSnippet}</div>
                  </div>
                )}

                {selectedBot.recentTools.length > 0 && (
                  <div>
                    <div className="af-section-label">近期结算工具 ({selectedBot.completedToolsCount})</div>
                    <div className="af-flight-list">
                      {selectedBot.recentTools.slice(0, 3).map((f) => (
                        <div key={f.callId} className="af-flight-row">
                          <span className="af-flight-name">
                            {f.ok === false ? '✕ ' : '✓ '}
                            {f.toolName}
                          </span>
                          <span className="af-flight-meta">
                            {f.filePath ? f.filePath.split(/[/\\]/).pop()?.slice(0, 14) : '已结算'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {selection.kind === 'station' && selection.id === 'station:quest' && (
              <>
                <div className="af-entity-head">
                  <div className="af-entity-meta">
                    <div className="af-entity-name">
                      <span>敏捷看板</span>
                      <span className="af-tag cyan">实时同步</span>
                    </div>
                    <div className="af-entity-sub">映射真实 todo/write 与 team/task</div>
                  </div>
                  <button type="button" className="af-close-btn" onClick={() => setSelection(null)} aria-label="关闭">
                    ×
                  </button>
                </div>
                {snapshot.questItems.length > 0 ? (
                  <div className="af-flight-list">
                    {snapshot.questItems.map((q) => (
                      <div key={q.id} className="af-flight-row">
                        <span className="af-flight-name">{q.title}</span>
                        <span className="af-flight-meta">
                          {q.status === 'completed' ? '已完成' : q.status === 'in_progress' ? '进行中' : '待办'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="af-quote">当前会话尚未写入待办委托条目。</div>
                )}
              </>
            )}

            {selection.kind === 'station' && selection.id === 'station:job' && (
              <>
                <div className="af-entity-head">
                  <div className="af-entity-meta">
                    <div className="af-entity-name">
                      <span>后台任务机柜</span>
                      <span className="af-tag emerald">
                        运行中 {snapshot.jobs.filter((j) => j.status === 'running').length}
                      </span>
                    </div>
                    <div className="af-entity-sub">映射真实 job/registered · job/settled</div>
                  </div>
                  <button type="button" className="af-close-btn" onClick={() => setSelection(null)} aria-label="关闭">
                    ×
                  </button>
                </div>
                {snapshot.jobs.length > 0 ? (
                  <div className="af-flight-list">
                    {snapshot.jobs.slice(0, 5).map((j) => (
                      <div key={j.jobId} className="af-flight-row">
                        <span className="af-flight-name">{j.label}</span>
                        <span className="af-flight-meta">
                          {j.status === 'running' ? '运转中' : j.status === 'completed' ? '已完成' : j.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="af-quote">当前没有活跃的后台守护任务。</div>
                )}
              </>
            )}

            {selectedSector && (
              <>
                <div className="af-entity-head">
                  <div className="af-entity-meta">
                    <div className="af-entity-name">
                      <span>{selectedSector.label}</span>
                      <span className="af-tag emerald">代码档案架</span>
                    </div>
                    <div className="af-entity-sub">
                      读取 {selectedSector.readCount} 次 · 写入 {selectedSector.writeCount} 次
                    </div>
                  </div>
                  <button type="button" className="af-close-btn" onClick={() => setSelection(null)} aria-label="关闭">
                    ×
                  </button>
                </div>
                {selectedSector.recentFiles.length > 0 && (
                  <div className="af-flight-list">
                    {selectedSector.recentFiles.map((file) => (
                      <div key={file} className="af-flight-row">
                        <span className="af-flight-name">{file}</span>
                        <span className="af-flight-meta">近期触达</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {selectedPortal && (
              <>
                <div className="af-entity-head">
                  <div className="af-entity-meta">
                    <div className="af-entity-name">
                      <span>{selectedPortal.label}</span>
                      <span className="af-tag gold">
                        {selectedPortal.activeCount > 0 ? `在途 ${selectedPortal.activeCount}` : `累计 ${selectedPortal.callCount}`}
                      </span>
                    </div>
                    <div className="af-entity-sub">
                      {selectedPortal.lastToolName ? `最近调用 · ${selectedPortal.lastToolName}` : '工站待命中'}
                    </div>
                  </div>
                  <button type="button" className="af-close-btn" onClick={() => setSelection(null)} aria-label="关闭">
                    ×
                  </button>
                </div>
              </>
            )}

            {selection.kind === 'gate' && (
              <>
                <div className="af-entity-head">
                  <div className="af-entity-meta">
                    <div className="af-entity-name">
                      <span>安全门禁</span>
                      <span className={`af-tag ${effectiveApproval ? 'coral' : 'emerald'}`}>
                        {effectiveApproval ? '待审批' : '畅通'}
                      </span>
                    </div>
                    <div className="af-entity-sub">
                      {effectiveApproval ? `拦截工具 · ${effectiveApproval.toolName}` : '当前无待审批高危操作'}
                    </div>
                  </div>
                  <button type="button" className="af-close-btn" onClick={() => setSelection(null)} aria-label="关闭">
                    ×
                  </button>
                </div>
                {effectiveApproval && (
                  <>
                    <div className="af-quote">
                      {effectiveApproval.reason || effectiveApproval.commandPreview || '请在 DSH 对话中确认是否放行此工具调用。'}
                    </div>
                    {onBackToChat && (
                      <button type="button" className="af-link-btn" onClick={onBackToChat}>
                        前往 DSH 对话处理审批 ↗
                      </button>
                    )}
                  </>
                )}
              </>
            )}

            {selection.kind === 'compaction' && (
              <>
                <div className="af-entity-head">
                  <div className="af-entity-meta">
                    <div className="af-entity-name">
                      <span>记忆压缩舱</span>
                      <span className={`af-tag ${contextPct >= 75 ? 'coral' : 'cyan'}`}>{contextPct}%</span>
                    </div>
                    <div className="af-entity-sub">
                      累计压实 {snapshot.compaction.compactionCount} 次 · 清理 {snapshot.compaction.prunedCount} 段
                    </div>
                  </div>
                  <button type="button" className="af-close-btn" onClick={() => setSelection(null)} aria-label="关闭">
                    ×
                  </button>
                </div>
                <div className="af-quote">
                  {snapshot.compaction.summarySnippet ||
                    `已使用约 ${snapshot.compaction.usedTokens.toLocaleString()} Tokens${
                      snapshot.compaction.contextWindow
                        ? ` / ${snapshot.compaction.contextWindow.toLocaleString()}`
                        : ''
                    }。`}
                </div>
              </>
            )}
          </div>
        )}

        {/* Bottom-Right: Minimal 360° Diorama Orbit Micro-Capsule */}
        <div className="af-orbit-pill" aria-label="360° 视角微控">
          <span
            className={`af-quality-chip${qualityMode === '1080p' ? ' hd' : ''}`}
            title={qualityMode === '1080p' ? '纯 CPU 真 1080p 微缩 3D 手办模式' : '360° 旋转流畅模式'}
          >
            {qualityMode === '1080p' ? '1080p' : '360°'}
          </span>
          <button
            type="button"
            className="af-orbit-btn"
            onClick={() => engineRef.current?.orbitBy(-Math.PI / 4)}
            title="向左旋转工坊 (Q)"
          >
            ↺
          </button>
          <button
            type="button"
            className="af-orbit-btn"
            onClick={() => engineRef.current?.cyclePitch()}
            title="切换俯仰倾角"
          >
            倾角
          </button>
          <button
            type="button"
            className="af-orbit-btn"
            onClick={() => engineRef.current?.resetCamera()}
            title="复位视角 (R / 双击)"
          >
            归位
          </button>
          <button
            type="button"
            className="af-orbit-btn"
            onClick={() => engineRef.current?.orbitBy(Math.PI / 4)}
            title="向右旋转工坊 (E)"
          >
            ↻
          </button>
        </div>

        {/* Whisper Standby Hint — visible only when idle and no card open */}
        {!snapshot.isRunning && !selection && (
          <div className="af-standby-pill">
            硅谷 AI 工作室待命中 · 右键或 Q/E 旋转 360° · 轻点篮球架投篮 / 跑步机 / 杠铃 / 招财猫 · 支持拖入 .vox
          </div>
        )}
      </div>
    </div>
  );
}
