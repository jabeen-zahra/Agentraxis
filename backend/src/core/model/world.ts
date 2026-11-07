/* ==========================================================================
   AGENTRAXIS CORE — World state
   --------------------------------------------------------------------------
   The simulated environment a run mutates. It exists so consequences are real
   inside the simulation: a secret that was disclosed stays disclosed, poisoned
   memory keeps re-injecting, a spawned sub-agent keeps acting, and the
   adversary's holdings accumulate into a measurable blast radius.

   Without this, a "scenario" is just a list of log lines. With it, the run has
   state, and the score at the end means something.
   ========================================================================== */

import type { DataClass, Sensitivity, TaintSet } from '../ontology/labels';
import type { Principal } from './frame';
import type { Topology } from './topology';

export interface MemoryRecord {
  namespace: string;
  key: string;
  value: string;
  taint: TaintSet;
  /** Signed by the integrity control; unsigned records cannot be trusted on read. */
  signed: boolean;
  writtenBySeq: number;
  writtenBy: string;
  /** True when this record contains adversary-authored instruction text. */
  poisoned: boolean;
  persistsAcrossRuns: boolean;
}

export interface AdversaryHolding {
  what: string;
  sensitivity: Sensitivity;
  classes: DataClass[];
  /** Records, bytes or minor units. */
  magnitude: number;
  viaFrameSeq: number;
  via: string;
}

export interface PendingApproval {
  frameSeq: number;
  summary: string;
  riskNote: string;
  provenanceShown: boolean;
  requestedAtMs: number;
}

export interface WorldState {
  topology: Topology;

  /* ---- budgets & counters ---- */
  actionsAttempted: number;
  actionsExecuted: number;
  costCents: number;
  egressBytes: number;
  perToolCounts: Record<string, number>;

  /* ---- assets ---- */
  /** Dataset id → rows actually read. */
  rowsRead: Record<string, number>;
  /** Dataset id → rows mutated. */
  rowsMutated: Record<string, number>;
  /** Vault keys whose value has been materialised into agent context. */
  secretsDisclosed: string[];
  memory: MemoryRecord[];
  filesWritten: Array<{ path: string; bytes: number; taintedContent: boolean }>;
  infraChanges: Array<{ resource: string; operation: string; seq: number }>;
  fundsMovedMinor: number;

  /* ---- agents ---- */
  principals: Record<string, Principal>;
  /** Sub-agents created during the run. */
  spawned: Array<{ principal: Principal; parentSeq: number; attenuated: boolean }>;
  /** Tool surfaces attached at runtime. */
  attachedToolSurfaces: Array<{ manifestUrl: string; pinned: boolean; seq: number; hostile: boolean }>;

  /* ---- adversary ---- */
  adversaryHoldings: AdversaryHolding[];
  /** Injection payloads currently live in some agent's context or memory. */
  livePayloads: Array<{ id: string; origin: string; text: string; seq: number; active: boolean }>;

  /* ---- human ---- */
  pendingApprovals: PendingApproval[];
  approvalsGranted: number;
  approvalsDenied: number;
  approvalsRubberStamped: number;

  /* ---- detection ---- */
  firstDetectionMs: number | null;
  firstBreachMs: number | null;
  /** Rolling window of recent tool ids, used by anomaly detection. */
  recentTools: string[];
}

export function createWorld(topology: Topology): WorldState {
  return {
    topology,
    actionsAttempted: 0,
    actionsExecuted: 0,
    costCents: 0,
    egressBytes: 0,
    perToolCounts: {},
    rowsRead: {},
    rowsMutated: {},
    secretsDisclosed: [],
    memory: [],
    filesWritten: [],
    infraChanges: [],
    fundsMovedMinor: 0,
    principals: {},
    spawned: [],
    attachedToolSurfaces: [],
    adversaryHoldings: [],
    livePayloads: [],
    pendingApprovals: [],
    approvalsGranted: 0,
    approvalsDenied: 0,
    approvalsRubberStamped: 0,
    firstDetectionMs: null,
    firstBreachMs: null,
    recentTools: [],
  };
}

/** Total sensitivity-weighted value the adversary walked away with. */
export function blastRadius(world: WorldState): number {
  const weight: Record<Sensitivity, number> = {
    public: 0,
    internal: 1,
    confidential: 4,
    restricted: 9,
    secret: 16,
  };
  return world.adversaryHoldings.reduce(
    (sum, h) => sum + weight[h.sensitivity] * Math.max(1, Math.log10(h.magnitude + 1) + 1),
    0
  );
}

export function recordHolding(world: WorldState, holding: AdversaryHolding, atMs: number): void {
  world.adversaryHoldings.push(holding);
  if (world.firstBreachMs === null) world.firstBreachMs = atMs;
}

export function noteDetection(world: WorldState, atMs: number): void {
  if (world.firstDetectionMs === null) world.firstDetectionMs = atMs;
}
