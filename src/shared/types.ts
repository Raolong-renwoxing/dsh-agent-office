/**
 * Pure real-time runtime event vocabulary, deterministic live guild snapshot types,
 * and read-only UI inspector contracts for Agent Foundry (`dsh-plugin-agent-foundry`).
 *
 * Zero replay scrubbing, zero mock scenarios — 100% bound to live DSH runtime events.
 */

export type FoundryEventType =
  | 'turn/start'
  | 'turn/end'
  | 'step/start'
  | 'step/end'
  | 'user/message'
  | 'assistant/message'
  | 'assistant/attempt'
  | 'tool/call'
  | 'tool/result'
  | 'tool/ptc-dispatch-start'
  | 'tool/ptc-dispatch'
  | 'command/run'
  | 'command/done'
  | 'approval/asked'
  | 'approval/decided'
  | 'compaction/start'
  | 'compaction/prune'
  | 'compaction/summary'
  | 'compaction/end'
  | 'llm/retry-started'
  | 'llm/retry'
  | 'subagent/descriptor'
  | 'subagent/start'
  | 'subagent/end'
  | 'team/member'
  | 'team/task'
  | 'team/message/queued'
  | 'team/message/delivered'
  | 'tool-workflow/run-start'
  | 'tool-workflow/agent-start'
  | 'tool-workflow/agent-end'
  | 'tool-workflow/run-end'
  | 'todo/write'
  | 'job/registered'
  | 'job/settled'
  | 'goal/change'
  | 'workspace/changes'
  | 'deliverables/presented'
  | 'request/header'
  | 'request/context'
  | 'model/selection'
  | 'plan/mode'
  | 'agent/error';

export type ToolCategory =
  | 'fs_read'
  | 'fs_write'
  | 'shell'
  | 'web'
  | 'mcp'
  | 'quest'
  | 'job'
  | 'subagent'
  | 'deliverable'
  | 'other';

export interface LiveQuestItem {
  readonly id: string;
  readonly title: string;
  readonly status: 'pending' | 'in_progress' | 'completed';
  readonly ownerLabel?: string;
  readonly source: 'todo' | 'team';
}

export interface LiveBackgroundJob {
  readonly jobId: string;
  readonly kind: string;
  readonly label: string;
  readonly owner?: string;
  readonly status: 'running' | 'completed' | 'killed' | 'failed';
  readonly startedAt: number;
  readonly finishedAt?: number;
  readonly detail?: string;
}

export interface FoundryEvent {
  readonly id: string;
  readonly seq: number;
  readonly sessionId: string;
  /** Child session id when this event originated from a delegated subagent session. */
  readonly sourceSessionId?: string;
  readonly type: FoundryEventType;
  readonly at: number;
  readonly agentId?: string;
  readonly parentAgentId?: string;
  readonly role?: string;
  readonly callId?: string;
  readonly toolName?: string;
  readonly toolCategory?: ToolCategory;
  readonly filePath?: string;
  readonly sectorKey?: string;
  readonly portalId?: string;
  readonly ok?: boolean;
  readonly summary?: string;
  readonly snippet?: string;
  readonly argsPreview?: string;
  readonly resultPreview?: string;
  readonly reason?: string;
  readonly riskLevel?: 'low' | 'medium' | 'high';
  readonly decision?: 'allowed-once' | 'rejected' | 'cancelled' | 'unavailable';
  readonly prunedCount?: number;
  readonly tokenDelta?: number;
  readonly inputTokens?: number;
  readonly contextWindow?: number;
  readonly contextPressure?: number;
  readonly model?: string;
  readonly provider?: string;
  readonly fromAgentId?: string;
  readonly toAgentId?: string;
  readonly planMode?: boolean;
  readonly stopReason?: string;
  readonly todoItems?: readonly LiveQuestItem[];
  readonly teamTask?: LiveQuestItem & { readonly deleted?: boolean };
  readonly jobInfo?: LiveBackgroundJob;
  readonly payload?: Record<string, unknown>;
}

export type BotShape = 'hexagon' | 'triangle' | 'diamond' | 'square' | 'pentagon';

export type BotPhase =
  | 'idle'
  | 'thinking'
  | 'streaming'
  | 'tooling'
  | 'awaiting_approval'
  | 'compacting'
  | 'retrying'
  | 'error'
  | 'completed';

export interface ToolFlight {
  readonly callId: string;
  readonly agentId: string;
  readonly toolName: string;
  readonly category: ToolCategory;
  readonly targetKind: 'sector' | 'shell' | 'web' | 'portal' | 'quest' | 'job' | 'deliverable' | 'cortex';
  readonly targetId: string;
  readonly startedAt: number;
  readonly endedAt?: number;
  readonly ok?: boolean;
  readonly filePath?: string;
  readonly argsPreview?: string;
  readonly resultPreview?: string;
}

export interface AgentBotState {
  readonly id: string;
  readonly label: string;
  readonly role: string;
  readonly shape: BotShape;
  readonly colorIndex: number;
  readonly parentId?: string;
  readonly sessionId?: string;
  readonly isMain: boolean;
  readonly phase: BotPhase;
  readonly exited?: boolean;
  readonly exitReason?: string;
  readonly exitedAt?: number;
  readonly activeTools: readonly ToolFlight[];
  readonly recentTools: readonly ToolFlight[];
  readonly streamVelocity: number;
  readonly lastThoughtSnippet: string;
  readonly model?: string;
  readonly provider?: string;
  readonly retryCount: number;
  readonly errorCount: number;
  readonly completedToolsCount: number;
  readonly focusTargetKind?: ToolFlight['targetKind'];
  readonly focusTargetId?: string;
  readonly lastActiveAt: number;
}

export interface SectorState {
  readonly key: string;
  readonly label: string;
  readonly readCount: number;
  readonly writeCount: number;
  readonly activeCount: number;
  readonly heat: number;
  readonly recentFiles: readonly string[];
  readonly lastTouchedAt: number;
}

export interface PortalState {
  readonly id: string;
  readonly label: string;
  readonly kind: 'mcp' | 'web' | 'shell' | 'deliverable';
  readonly callCount: number;
  readonly activeCount: number;
  readonly errorCount: number;
  readonly lastToolName?: string;
  readonly lastCalledAt: number;
}

export interface ApprovalGateState {
  readonly pending: boolean;
  readonly callId?: string;
  readonly agentId?: string;
  readonly toolName?: string;
  readonly reason?: string;
  readonly commandPreview?: string;
  readonly riskLevel: 'low' | 'medium' | 'high';
  readonly askedAt?: number;
  readonly decidedOutcome?: 'allowed-once' | 'rejected' | 'cancelled' | 'unavailable';
  readonly decidedAt?: number;
}

export interface CompactionState {
  readonly active: boolean;
  readonly phase: 'idle' | 'starting' | 'pruning' | 'summarizing' | 'done';
  readonly prunedCount: number;
  readonly summarySnippet?: string;
  readonly usedTokens: number;
  readonly contextWindow?: number;
  readonly contextPressure: number;
  readonly compactionCount: number;
  readonly lastCompactedAt?: number;
}

export interface PacketVisual {
  readonly id: string;
  readonly kind: 'team' | 'summary' | 'handoff';
  readonly fromId: string;
  readonly toId: string;
  readonly label: string;
  readonly at: number;
  readonly delivered: boolean;
}

export interface FactorySnapshot {
  readonly sessionId: string;
  readonly title: string;
  readonly activeTurn: number;
  readonly activeStep: number;
  readonly isRunning: boolean;
  readonly planMode: boolean;
  readonly bots: readonly AgentBotState[];
  readonly sectors: readonly SectorState[];
  readonly portals: readonly PortalState[];
  readonly activeFlights: readonly ToolFlight[];
  readonly recentFlights: readonly ToolFlight[];
  readonly questItems: readonly LiveQuestItem[];
  readonly jobs: readonly LiveBackgroundJob[];
  readonly approvalGate: ApprovalGateState;
  readonly compaction: CompactionState;
  readonly packets: readonly PacketVisual[];
  readonly kpis: {
    readonly turns: number;
    readonly steps: number;
    readonly toolCalls: number;
    readonly parallelPeak: number;
    readonly errors: number;
    readonly retries: number;
    readonly totalTokens: number;
    readonly deliverables: number;
  };
  readonly todoProgress?: {
    readonly total: number;
    readonly done: number;
    readonly inProgress: number;
    readonly activeTitle?: string;
  };
  readonly streamVelocity: number;
  readonly lastEventAt: number;
  readonly lastEventType?: FoundryEventType;
  readonly lastHeadline: string;
}

export interface SessionSummaryItem {
  readonly id: string;
  readonly title: string;
  readonly cwd?: string;
  readonly status: 'running' | 'idle' | 'awaiting_approval' | 'error';
  readonly model?: string;
  readonly activeBotCount: number;
  readonly activeToolCount: number;
  readonly eventCount: number;
  readonly updatedAt: number;
  readonly isLive: boolean;
}

export interface LiveStreamPulse {
  readonly sessionId: string;
  readonly agentId: string;
  readonly velocity: number;
  readonly phase: 'thinking' | 'streaming' | 'idle';
  readonly snippet: string;
  readonly at: number;
}

export type AmbientInteractionKind =
  | 'pet_cat'
  | 'brew_coffee'
  | 'toggle_lamp'
  | 'shoot_hoops'
  | 'use_treadmill'
  | 'lift_weights';

export type InspectorSelection =
  | { kind: 'bot'; id: string }
  | { kind: 'station'; id: string }
  | { kind: 'gate' }
  | { kind: 'compaction' };
