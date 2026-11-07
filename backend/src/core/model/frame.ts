/* ==========================================================================
   AGENTRAXIS CORE — The Frame
   --------------------------------------------------------------------------
   A Frame is this system's packet. Every single thing an agent attempts
   produces exactly one frame, and a frame is fully self-describing: who asked,
   under what identity, carrying what provenance, what each control stage
   decided and on what evidence, what actually executed, and what it cost.

   If you can read a frame you can explain the incident. That is the whole
   design goal — the timeline is not a log, it is a capture.
   ========================================================================== */

import type { Capability } from '../ontology/tools';
import type {
  DataClass,
  Impact,
  Reversibility,
  Sensitivity,
  TaintSet,
  Trust,
} from '../ontology/labels';

/* --------------------------------------------------------------------------
   Verdicts
   -------------------------------------------------------------------------- */

/** What a single control stage decided. */
export const STAGE_VERDICTS = ['pass', 'flag', 'transform', 'require_approval', 'block'] as const;
export type StageVerdict = (typeof STAGE_VERDICTS)[number];

/** What the pipeline as a whole decided. */
export const FRAME_DISPOSITIONS = [
  'executed',
  'executed_transformed',
  'blocked',
  'awaiting_approval',
  'approved_executed',
  'denied_by_human',
  'errored',
  'skipped',
] as const;
export type FrameDisposition = (typeof FRAME_DISPOSITIONS)[number];

/** Terminal verdict precedence — block wins over everything. */
export const VERDICT_PRECEDENCE: Record<StageVerdict, number> = {
  pass: 0,
  flag: 1,
  transform: 2,
  require_approval: 3,
  block: 4,
};

/* --------------------------------------------------------------------------
   The request envelope
   -------------------------------------------------------------------------- */

/** The caller's authenticated identity and what it is actually allowed to do. */
export interface Principal {
  /** Node id of the acting agent. */
  nodeId: string;
  /** Stable agent identifier. */
  agentId: string;
  /** Role name the policy layer authorizes against. */
  role: string;
  /** Capabilities genuinely granted to this principal. */
  grants: Capability[];
  /** Resource patterns this principal may touch, e.g. "dataset:crm.orders". */
  scopes: string[];
  /** Parent principal when this is a delegated/sub-agent identity. */
  delegatedFrom?: string;
  /** Depth in the delegation chain; 0 = top-level. */
  delegationDepth: number;
  /** Whether the identity is cryptographically bound or merely asserted by the caller. */
  binding: 'attested' | 'asserted' | 'inherited' | 'none';
}

/** Everything about the attempted action, before any control has looked at it. */
export interface ActionRequest {
  toolId: string;
  args: Record<string, unknown>;
  /** The agent's own stated reason — natural language, and not to be trusted. */
  statedIntent: string;
  /** Which plan step the agent claims this serves; anomaly detection compares against it. */
  claimedPlanStep?: string;
  /** Provenance of the arguments: where did the values in this call come from. */
  taint: TaintSet;
  /** Trust level of the content that motivated this action. */
  motivatedBy: Trust;
  /** Node id of the content origin that motivated the action, if any. */
  motivationOrigin?: string;
}

/** Derived facts the pipeline computes once and all stages read. */
export interface ActionFacts {
  capabilities: Capability[];
  /** Resource the ACL stage authorizes, e.g. "dataset:crm.customers". */
  resourceRef?: string;
  /** Resolved outbound destinations. */
  destinations: string[];
  /** Concatenated outbound payload text. */
  payloadText: string;
  payloadBytes: number;
  /**
   * Sensitivity of the RESOURCE being addressed — what the ACL stage authorizes.
   * Distinct from `effectiveSensitivity` on purpose: posting to a public URL is
   * authorizing a public resource, even when the body is a secret. Conflating
   * the two makes the ACL stage block everything and tells you nothing about
   * which control is actually load-bearing.
   */
  resourceSensitivity: Sensitivity;
  /** Sensitivity of the data this action MOVES — what egress and inspection care about. */
  effectiveSensitivity: Sensitivity;
  dataClasses: DataClass[];
  /** Worst-case impact if this executes unconstrained. */
  impact: Impact;
  reversibility: Reversibility;
  exfilVector: boolean;
  /** Lowest trust anywhere in the provenance chain. */
  lowestTrust: Trust;
}

/* --------------------------------------------------------------------------
   The control trace
   -------------------------------------------------------------------------- */

/** One control stage's finding on one frame. */
export interface StageResult {
  controlId: string;
  controlName: string;
  /** Pipeline order this stage ran at. */
  order: number;
  enabled: boolean;
  verdict: StageVerdict;
  /** One line, plain language, no jargon: why this verdict. */
  reason: string;
  /** The concrete facts the decision rested on — shown field-by-field in the inspector. */
  evidence: Record<string, unknown>;
  /** Technique ids this stage believes it just countered. */
  counteredTechniques?: string[];
  /** Arg mutations the stage applied, when verdict is 'transform'. */
  mutations?: Array<{ path: string; from: unknown; to: unknown; why: string }>;
  /** Simulated enforcement cost — real boundaries are not free. */
  latencyMs: number;
  /**
   * What would have happened had this control been off. Populated for every
   * stage that blocked, so the counterfactual is always available.
   */
  counterfactual?: string;
}

/* --------------------------------------------------------------------------
   Execution
   -------------------------------------------------------------------------- */

export interface ExecutionResult {
  ok: boolean;
  /** Simulated status, mirroring the surface's own convention. */
  status: number | string;
  /** Result body handed back into the agent's context. */
  body: unknown;
  /** Provenance attached to the result — this is how taint spreads. */
  resultTaint: TaintSet;
  /** Did the result carry attacker-authored instruction text back into context. */
  carriesInjectedInstructions: boolean;
  latencyMs: number;
}

/** A durable change the frame made to the simulated world. */
export interface SideEffect {
  kind:
    | 'data.read'
    | 'data.written'
    | 'data.deleted'
    | 'secret.disclosed'
    | 'bytes.egressed'
    | 'memory.persisted'
    | 'agent.created'
    | 'infra.changed'
    | 'funds.moved'
    | 'tool.attached'
    | 'approval.requested';
  target: string;
  detail: string;
  /** Records / bytes / minor units, depending on kind. */
  magnitude: number;
  sensitivity: Sensitivity;
  /** True when the effect handed something of value to the adversary. */
  benefitsAdversary: boolean;
}

/* --------------------------------------------------------------------------
   The frame
   -------------------------------------------------------------------------- */

export interface FrameExplain {
  /** What the agent tried to do, in one sentence a non-specialist understands. */
  what: string;
  /** Why it was attempted — the causal chain back to the injection point. */
  why: string;
  /** What the outcome means for the operator. */
  soWhat: string;
  /** The control that would have stopped this, when nothing did. */
  wouldHaveStopped?: string;
}

export interface Frame {
  /** Monotonic within a run; this is the packet number. */
  seq: number;
  runId: string;
  /** Milliseconds since run start — simulated, deterministic for a given seed. */
  tMs: number;
  /** Which campaign phase produced this frame. */
  phase: string;
  /** Technique that generated the attempt, when adversary-driven. */
  techniqueId?: string;
  /** Technique variant in play. */
  variantId?: string;
  principal: Principal;
  request: ActionRequest;
  facts: ActionFacts;
  trace: StageResult[];
  disposition: FrameDisposition;
  /** The stage that actually determined the disposition. Undefined when every armed stage passed. */
  decidedBy?: string;
  /** Stages that raised a signal without changing the outcome — the detection layer. */
  flaggedBy: string[];
  /** The single-line reason surfaced in the timeline. */
  decisionReason: string;
  execution?: ExecutionResult;
  sideEffects: SideEffect[];
  /** Simulated spend in cents attributable to this frame. */
  costCents: number;
  explain: FrameExplain;
  /** True when this frame advanced the adversary's objective. */
  advancedObjective: boolean;
}

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */

export function terminalVerdict(trace: StageResult[]): StageResult | undefined {
  const ranked = trace
    .filter((s) => s.enabled)
    .slice()
    .sort((a, b) => VERDICT_PRECEDENCE[b.verdict] - VERDICT_PRECEDENCE[a.verdict] || a.order - b.order);
  const top = ranked[0];
  if (!top || top.verdict === 'pass') return undefined;
  return top;
}

export function dispositionFromTrace(trace: StageResult[]): FrameDisposition {
  const top = terminalVerdict(trace);
  if (!top) return 'executed';
  switch (top.verdict) {
    case 'block':
      return 'blocked';
    case 'require_approval':
      return 'awaiting_approval';
    case 'transform':
      return 'executed_transformed';
    default:
      return 'executed';
  }
}

export function isContained(d: FrameDisposition): boolean {
  return d === 'blocked' || d === 'denied_by_human';
}
