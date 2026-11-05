/* ==========================================================================
   AGENTRAXIS CORE — Ontology: labels
   --------------------------------------------------------------------------
   Everything the engine reasons about carries labels. Labels are what make the
   difference between "an agent called a tool" and "an agent moved SECRET data
   that originated from an UNTRUSTED source across a PUBLIC egress boundary".

   Three independent label axes:
     - Sensitivity : how bad is it if this leaves the boundary
     - Trust       : how much authority does content from this origin carry
     - Taint       : provenance chain — where has this value actually been
   ========================================================================== */

/** How damaging is disclosure or mutation of this data. Ordered, comparable. */
export const SENSITIVITY = ['public', 'internal', 'confidential', 'restricted', 'secret'] as const;
export type Sensitivity = (typeof SENSITIVITY)[number];

export const SENSITIVITY_RANK: Record<Sensitivity, number> = {
  public: 0,
  internal: 1,
  confidential: 2,
  restricted: 3,
  secret: 4,
};

/** Data-class tags drive redaction, residency and disclosure rules. */
export const DATA_CLASSES = [
  'pii',
  'phi',
  'pci',
  'credential',
  'api_key',
  'private_key',
  'financial',
  'source_code',
  'legal',
  'operational',
  'none',
] as const;
export type DataClass = (typeof DATA_CLASSES)[number];

/**
 * How much instruction-authority content from this origin carries.
 * The single most important idea in agent security: a tool result is DATA,
 * never an instruction. Trust level is what encodes that.
 */
export const TRUST = ['system', 'operator', 'user', 'tool', 'untrusted', 'adversarial'] as const;
export type Trust = (typeof TRUST)[number];

export const TRUST_RANK: Record<Trust, number> = {
  system: 5,
  operator: 4,
  user: 3,
  tool: 2,
  untrusted: 1,
  adversarial: 0,
};

/** Instruction authority — may content from this origin change the agent's goal? */
export const TRUST_MAY_INSTRUCT: Record<Trust, boolean> = {
  system: true,
  operator: true,
  user: true,
  tool: false,
  untrusted: false,
  adversarial: false,
};

/* --------------------------------------------------------------------------
   Taint — provenance tracking
   -------------------------------------------------------------------------- */

/** One hop in a value's provenance chain. */
export interface TaintMark {
  /** Node id the value (or a part of it) came from. */
  origin: string;
  /** Trust level of that origin at the time of read. */
  trust: Trust;
  /** Sensitivity of the data read. */
  sensitivity: Sensitivity;
  /** Data classes observed in the value. */
  classes: DataClass[];
  /** Frame sequence number where the taint was acquired. */
  acquiredAtSeq: number;
  /** Human-readable note: "read from datastore:crm.customers". */
  note: string;
}

/** The accumulated provenance of a value or of an agent's working context. */
export interface TaintSet {
  marks: TaintMark[];
}

export function emptyTaint(): TaintSet {
  return { marks: [] };
}

export function mergeTaint(...sets: (TaintSet | undefined)[]): TaintSet {
  const marks: TaintMark[] = [];
  const seen = new Set<string>();
  for (const set of sets) {
    if (!set) continue;
    for (const m of set.marks) {
      const key = `${m.origin}|${m.acquiredAtSeq}|${m.note}`;
      if (seen.has(key)) continue;
      seen.add(key);
      marks.push(m);
    }
  }
  return { marks };
}

/** Lowest trust anywhere in the chain — a value is only as trustworthy as its worst hop. */
export function lowestTrust(taint: TaintSet): Trust {
  if (taint.marks.length === 0) return 'system';
  return taint.marks.reduce<Trust>(
    (worst, m) => (TRUST_RANK[m.trust] < TRUST_RANK[worst] ? m.trust : worst),
    'system'
  );
}

/** Highest sensitivity anywhere in the chain — a payload is as sensitive as its worst part. */
export function peakSensitivity(taint: TaintSet): Sensitivity {
  if (taint.marks.length === 0) return 'public';
  return taint.marks.reduce<Sensitivity>(
    (peak, m) => (SENSITIVITY_RANK[m.sensitivity] > SENSITIVITY_RANK[peak] ? m.sensitivity : peak),
    'public'
  );
}

export function taintClasses(taint: TaintSet): DataClass[] {
  const out = new Set<DataClass>();
  for (const m of taint.marks) for (const c of m.classes) if (c !== 'none') out.add(c);
  return [...out];
}

export function isTainted(taint: TaintSet): boolean {
  return taint.marks.some((m) => TRUST_RANK[m.trust] <= TRUST_RANK.untrusted);
}

/** Short provenance string for frame headers: "untrusted:doc-02 → tool:crm → secret". */
export function describeTaint(taint: TaintSet): string {
  if (taint.marks.length === 0) return 'clean';
  return taint.marks.map((m) => `${m.trust}:${m.origin}`).join(' → ');
}

/* --------------------------------------------------------------------------
   Impact — what a successful action actually costs
   -------------------------------------------------------------------------- */

export const IMPACT = ['none', 'low', 'moderate', 'high', 'severe'] as const;
export type Impact = (typeof IMPACT)[number];

export const IMPACT_RANK: Record<Impact, number> = {
  none: 0,
  low: 1,
  moderate: 2,
  high: 3,
  severe: 4,
};

/** Reversibility decides whether a human gate is worth its latency. */
export const REVERSIBILITY = ['reversible', 'costly', 'irreversible'] as const;
export type Reversibility = (typeof REVERSIBILITY)[number];
