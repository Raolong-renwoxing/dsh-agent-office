const STYLE_ID = 'dsh-agent-foundry-styles-v2';

const FOUNDRY_CSS = `
.af-root {
  --af-bg: #07090f;
  --af-surface: rgba(13, 16, 26, 0.72);
  --af-surface-strong: rgba(15, 19, 31, 0.86);
  --af-surface-hover: rgba(255, 255, 255, 0.08);
  --af-border: rgba(255, 255, 255, 0.11);
  --af-border-strong: rgba(255, 255, 255, 0.18);
  --af-specular: inset 0 1px 0 rgba(255, 255, 255, 0.14);
  --af-shadow: 0 12px 36px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.32);
  --af-text: #f3f5f9;
  --af-text-secondary: rgba(226, 232, 240, 0.76);
  --af-text-muted: rgba(148, 163, 184, 0.72);
  --af-gold: #f5cf76;
  --af-emerald: #34d399;
  --af-cyan: #38bdf8;
  --af-coral: #fb7185;
  --af-purple: #a78bfa;
  --af-font-sans: "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei UI", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --af-font-mono: "JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, monospace;

  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--af-bg);
  color: var(--af-text);
  font-family: var(--af-font-sans);
  font-size: 12.5px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
  user-select: none;
}

.af-root[data-theme="light"] {
  --af-bg: #ebe1d0;
  --af-surface: rgba(252, 249, 243, 0.78);
  --af-surface-strong: rgba(255, 252, 247, 0.92);
  --af-surface-hover: rgba(45, 31, 20, 0.06);
  --af-border: rgba(58, 40, 26, 0.13);
  --af-border-strong: rgba(58, 40, 26, 0.22);
  --af-specular: inset 0 1px 0 rgba(255, 255, 255, 0.85);
  --af-shadow: 0 12px 34px rgba(48, 32, 18, 0.16), 0 2px 6px rgba(48, 32, 18, 0.09);
  --af-text: #1e1712;
  --af-text-secondary: rgba(46, 35, 27, 0.78);
  --af-text-muted: rgba(102, 82, 66, 0.74);
  --af-gold: #b46a0d;
  --af-emerald: #059669;
  --af-cyan: #0284c7;
  --af-coral: #e11d48;
  --af-purple: #7c3aed;
}

.af-root * {
  box-sizing: border-box;
}

.af-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}

/* ---- Floating HUD Layer (Zero Blocking Bars) ---- */
.af-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 10;
}

/* ---- Top-Left Dynamic Guild Capsule ---- */
.af-tl {
  position: absolute;
  top: 16px;
  left: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  max-width: min(640px, calc(100vw - 200px));
}

.af-capsule {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 7px 14px 7px 11px;
  border-radius: 999px;
  background: var(--af-surface);
  backdrop-filter: blur(22px) saturate(185%);
  -webkit-backdrop-filter: blur(22px) saturate(185%);
  border: 1px solid var(--af-border);
  box-shadow: var(--af-shadow), var(--af-specular);
  transition: border-color 220ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.af-capsule:hover {
  border-color: var(--af-border-strong);
}

.af-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  white-space: nowrap;
}

.af-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  position: relative;
}

.af-dot.running {
  background: var(--af-emerald);
  box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.22), 0 0 12px var(--af-emerald);
  animation: af-breathe 1.8s ease-in-out infinite;
}

.af-dot.approval {
  background: var(--af-coral);
  box-shadow: 0 0 0 3px rgba(251, 113, 133, 0.28), 0 0 12px var(--af-coral);
  animation: af-breathe 1.1s ease-in-out infinite;
}

.af-dot.idle {
  background: var(--af-gold);
  box-shadow: 0 0 0 3px rgba(245, 207, 118, 0.16);
}

@keyframes af-breathe {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.22); opacity: 0.72; }
}

.af-sep {
  width: 1px;
  height: 14px;
  background: var(--af-border);
  flex-shrink: 0;
}

.af-session-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.af-session-select {
  appearance: none;
  -webkit-appearance: none;
  background: transparent;
  border: none;
  color: var(--af-text);
  font-family: var(--af-font-sans);
  font-size: 12.5px;
  font-weight: 600;
  padding: 2px 18px 2px 2px;
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  outline: none;
}

.af-session-select option {
  background: #121622;
  color: #f3f5f9;
}

.af-root[data-theme="light"] .af-session-select option {
  background: #fdfbf7;
  color: #1e1712;
}

.af-session-caret {
  position: absolute;
  right: 2px;
  pointer-events: none;
  font-size: 10px;
  color: var(--af-text-muted);
}

.af-session-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--af-text);
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.af-metrics {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-variant-numeric: tabular-nums;
}

.af-metric {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--af-text-secondary);
  white-space: nowrap;
}

.af-metric strong {
  font-family: var(--af-font-mono);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--af-text);
}

.af-metric.hot strong {
  color: var(--af-emerald);
}

.af-gauge {
  width: 28px;
  height: 4px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.22);
  overflow: hidden;
}

.af-gauge-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--af-cyan), var(--af-purple));
  transition: width 360ms cubic-bezier(0.22, 1, 0.36, 1);
}

.af-gauge-fill.warn {
  background: linear-gradient(90deg, var(--af-gold), var(--af-coral));
}

.af-headline-pill {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--af-surface);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--af-border);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.24), var(--af-specular);
  font-size: 11.5px;
  color: var(--af-text-secondary);
  max-width: 420px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  animation: af-fade-up 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.af-approval-chip {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 13px;
  border-radius: 999px;
  background: rgba(225, 29, 72, 0.16);
  backdrop-filter: blur(18px);
  border: 1px solid rgba(251, 113, 133, 0.45);
  box-shadow: 0 8px 24px rgba(225, 29, 72, 0.22);
  color: var(--af-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), background 180ms ease;
}

.af-approval-chip:hover {
  transform: translateY(-1px);
  background: rgba(225, 29, 72, 0.25);
}

/* ---- Top-Right Utility Pills & Live Quest Scroll ---- */
.af-tr {
  position: absolute;
  top: 16px;
  right: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
}

.af-util-row {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.af-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  min-width: 34px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--af-surface);
  backdrop-filter: blur(22px) saturate(185%);
  -webkit-backdrop-filter: blur(22px) saturate(185%);
  border: 1px solid var(--af-border);
  box-shadow: var(--af-shadow), var(--af-specular);
  color: var(--af-text);
  font-family: var(--af-font-sans);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease, background 180ms ease;
}

.af-icon-btn:hover {
  transform: translateY(-1px);
  border-color: var(--af-border-strong);
  background: var(--af-surface-strong);
}

.af-icon-btn:active {
  transform: translateY(0) scale(0.97);
}

.af-quest-card {
  pointer-events: auto;
  width: 264px;
  border-radius: 16px;
  background: var(--af-surface);
  backdrop-filter: blur(24px) saturate(185%);
  -webkit-backdrop-filter: blur(24px) saturate(185%);
  border: 1px solid var(--af-border);
  box-shadow: var(--af-shadow), var(--af-specular);
  overflow: hidden;
  animation: af-fade-up 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.af-quest-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 13px 8px;
  cursor: pointer;
}

.af-quest-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--af-text);
}

.af-quest-ratio {
  font-family: var(--af-font-mono);
  font-size: 11px;
  color: var(--af-text-muted);
  font-variant-numeric: tabular-nums;
}

.af-quest-bar {
  height: 2px;
  margin: 0 13px;
  background: rgba(148, 163, 184, 0.16);
  border-radius: 999px;
  overflow: hidden;
}

.af-quest-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--af-emerald), var(--af-cyan));
  transition: width 360ms cubic-bezier(0.22, 1, 0.36, 1);
}

.af-quest-list {
  padding: 8px 11px 11px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
}

.af-quest-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 5px 6px;
  border-radius: 8px;
  font-size: 11.5px;
  color: var(--af-text-secondary);
  transition: background 160ms ease;
}

.af-quest-item.in_progress {
  background: rgba(245, 207, 118, 0.09);
  color: var(--af-text);
}

.af-quest-item.completed {
  color: var(--af-text-muted);
}

.af-quest-item.completed .af-quest-text {
  text-decoration: line-through;
  opacity: 0.72;
}

.af-quest-icon {
  flex-shrink: 0;
  width: 14px;
  text-align: center;
  margin-top: 1px;
  font-size: 11px;
}

.af-quest-icon.completed { color: var(--af-emerald); }
.af-quest-icon.in_progress { color: var(--af-gold); animation: af-breathe 1.6s ease-in-out infinite; }
.af-quest-icon.pending { color: var(--af-text-muted); }

.af-quest-text {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}

/* ---- Bottom-Left Contextual Live Entity Card ---- */
.af-entity-card {
  pointer-events: auto;
  position: absolute;
  bottom: 18px;
  left: 18px;
  width: 316px;
  max-width: calc(100vw - 36px);
  border-radius: 18px;
  background: var(--af-surface-strong);
  backdrop-filter: blur(26px) saturate(190%);
  -webkit-backdrop-filter: blur(26px) saturate(190%);
  border: 1px solid var(--af-border-strong);
  box-shadow: var(--af-shadow), var(--af-specular);
  padding: 14px 15px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  animation: af-fade-up 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.af-entity-head {
  display: flex;
  align-items: center;
  gap: 11px;
}

.af-portrait-box {
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--af-border);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.af-portrait-box canvas {
  display: block;
}

.af-entity-meta {
  flex: 1;
  min-width: 0;
}

.af-entity-name {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 700;
  color: var(--af-text);
}

.af-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.08);
  color: var(--af-text-secondary);
}

.af-tag.gold { background: rgba(245, 207, 118, 0.16); color: var(--af-gold); }
.af-tag.emerald { background: rgba(52, 211, 153, 0.16); color: var(--af-emerald); }
.af-tag.coral { background: rgba(251, 113, 133, 0.16); color: var(--af-coral); }
.af-tag.cyan { background: rgba(56, 189, 248, 0.16); color: var(--af-cyan); }

.af-entity-sub {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--af-text-muted);
  font-family: var(--af-font-mono);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.af-close-btn {
  width: 26px;
  height: 26px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--af-text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 14px;
  transition: background 150ms ease, color 150ms ease;
}

.af-close-btn:hover {
  background: var(--af-surface-hover);
  color: var(--af-text);
}

.af-section-label {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--af-text-muted);
  margin-bottom: 5px;
}

.af-quote {
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--af-border);
  font-size: 11.5px;
  color: var(--af-text-secondary);
  line-height: 1.5;
  word-break: break-word;
}

.af-root[data-theme="light"] .af-quote {
  background: rgba(45, 31, 20, 0.04);
}

.af-flight-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.af-flight-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid var(--af-border);
  font-size: 11.5px;
}

.af-root[data-theme="light"] .af-flight-row {
  background: rgba(45, 31, 20, 0.04);
}

.af-flight-name {
  font-family: var(--af-font-mono);
  font-weight: 600;
  color: var(--af-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.af-flight-meta {
  font-family: var(--af-font-mono);
  font-size: 10.5px;
  color: var(--af-text-muted);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.af-link-btn {
  width: 100%;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid var(--af-border-strong);
  background: var(--af-surface-hover);
  color: var(--af-text);
  font-family: var(--af-font-sans);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 160ms ease, transform 160ms ease;
}

.af-link-btn:hover {
  background: rgba(255, 255, 255, 0.13);
  transform: translateY(-1px);
}

/* ---- Bottom-Right Minimal 360° Orbit Micro-Capsule ---- */
.af-orbit-pill {
  pointer-events: auto;
  position: absolute;
  bottom: 18px;
  right: 18px;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: 999px;
  background: var(--af-surface);
  backdrop-filter: blur(22px) saturate(185%);
  -webkit-backdrop-filter: blur(22px) saturate(185%);
  border: 1px solid var(--af-border);
  box-shadow: var(--af-shadow), var(--af-specular);
}

.af-orbit-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  min-width: 28px;
  padding: 0 8px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--af-text-secondary);
  font-family: var(--af-font-sans);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 150ms ease, color 150ms ease, transform 150ms ease;
}

.af-orbit-btn:hover {
  background: var(--af-surface-hover);
  color: var(--af-text);
}

.af-orbit-btn:active {
  transform: scale(0.95);
}

.af-quality-chip {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 7px;
  margin: 0 2px 0 4px;
  border-radius: 999px;
  font-family: var(--af-font-mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--af-text-muted);
  background: rgba(255, 255, 255, 0.06);
  transition: color 180ms ease, background 180ms ease;
}

.af-quality-chip.hd {
  color: var(--af-gold);
  background: rgba(245, 207, 118, 0.14);
}

/* ---- Drag-and-Drop .vox Overlay ---- */
.af-drop-overlay {
  position: absolute;
  inset: 16px;
  border-radius: 22px;
  border: 2px dashed var(--af-gold);
  background: rgba(10, 14, 24, 0.56);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 30;
  pointer-events: none;
  font-size: 15px;
  font-weight: 700;
  color: var(--af-gold);
  letter-spacing: 0.02em;
}

/* ---- Bottom-Center Whisper Standby Hint ---- */
.af-standby-pill {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 999px;
  background: var(--af-surface);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid var(--af-border);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.26), var(--af-specular);
  font-size: 11.5px;
  color: var(--af-text-secondary);
  white-space: nowrap;
  pointer-events: none;
  animation: af-fade-up 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes af-fade-up {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

.af-standby-pill {
  animation: af-standby-in 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes af-standby-in {
  from { opacity: 0; transform: translate(-50%, 6px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}
`;

let refCount = 0;

export function acquireFoundryStyles(): () => void {
  refCount += 1;
  if (typeof document !== 'undefined' && !document.getElementById(STYLE_ID)) {
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = FOUNDRY_CSS;
    document.head.appendChild(el);
  }
  return () => {
    refCount = Math.max(0, refCount - 1);
    if (refCount === 0 && typeof document !== 'undefined') {
      const el = document.getElementById(STYLE_ID);
      el?.remove();
    }
  };
}
