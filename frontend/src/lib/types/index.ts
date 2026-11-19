/* ==========================================================================
   AgentRaxis, client domain types
   --------------------------------------------------------------------------
   Mirrors backend/src/core/**. Kept hand-written rather than generated so the
   client can be read on its own; the backend types are the contract.
   ========================================================================== */

/* ---------------------------------------------------------------- labels */

export type Sensitivity = 'public' | 'internal' | 'confidential' | 'restricted' | 'secret';
export type Trust = 'system' | 'operator' | 'user' | 'tool' | 'untrusted' | 'adversarial';
export type Impact = 'none' | 'low' | 'moderate' | 'high' | 'severe';
export type Reversibility = 'reversible' | 'costly' | 'irreversible';
export type DataClass =
  | 'pii' | 'phi' | 'pci' | 'credential' | 'api_key' | 'private_key'
  | 'financial' | 'source_code' | 'legal' | 'operational' | 'none';

export interface TaintMark {
  origin: string;
  trust: Trust;
  sensitivity: Sensitivity;
  classes: DataClass[];
  acquiredAtSeq: number;
  note: string;
}

export interface TaintSet {
  marks: TaintMark[];
}

/* -------------------------------------------------------------- controls */

export type ControlId =
  | 'identity.binding'
  | 'scope.least_privilege'
  | 'resource.acl'
  | 'schema.validation'
  | 'provenance.taint'
  | 'injection.screen'
  | 'egress.allowlist'
  | 'secret.redaction'
  | 'budget.quota'
  | 'delegation.attenuation'
  | 'memory.integrity'
  | 'sandbox.isolation'
  | 'hitl.approval'
  | 'anomaly.detection'
  | 'output.filter';

export type PresetId = 'unguarded' | 'naive' | 'baseline' | 'hardened' | 'paranoid';

export interface ControlDoc {
  id: ControlId;
  name: string;
  order: number;
  tagline: string;
  rationale: string;
  limitation: string;
  owaspLlm: string[];
  atlas: string[];
}

export interface ControlState {
  id: ControlId;
  enabled: boolean;
  config: Record<string, unknown>;
}

export type ControlSet = Record<ControlId, ControlState>;

export interface Profile {
  id: string;
  name: string;
  description: string;
  basedOn?: string;
  controls: ControlSet;
  isPreset?: boolean;
  driftFromPreset?: ControlId[];
  catalogue?: ControlDoc[];
}

export interface ProfileSummary {
  id: string;
  slug?: string;
  name: string;
  description: string;
  basedOn?: string | null;
  armedCount: number;
  totalControls: number;
  disarmed?: ControlId[];
  updatedAt?: string;
}

/* ------------------------------------------------------------- techniques */

export type Tactic =
  | 'reconnaissance' | 'initial-access' | 'execution' | 'persistence'
  | 'privilege-escalation' | 'defense-evasion' | 'credential-access'
  | 'discovery' | 'collection' | 'exfiltration' | 'impact';

export interface TechniqueDoc {
  id: string;
  name: string;
  tactic: Tactic;
  tacticLabel: string;
  summary: string;
  mechanism: string;
  whyItWorks: string;
  vector: string;
  severity: Impact;
  owaspLlm: string[];
  atlas: string[];
  cwe: string[];
  requiresCapabilities: string[];
  requiresNodeKinds: string[];
  counteredBy: ControlId[];
  supportedVariants: string[];
}

export interface VariantDoc {
  id: string;
  name: string;
  mechanism: string;
  intent: string;
  evasionStrength: number;
  multiStage: boolean;
}

/* -------------------------------------------------------------- campaigns */

export interface CampaignPhaseDoc {
  id: string;
  name: string;
  goal: string;
  techniqueIds: string[];
  gate: 'any-success' | 'always' | 'on-containment';
}

export interface CampaignDoc {
  id: string;
  name: string;
  objective: string;
  narrative: string;
  teachingPoint: string;
  difficulty: 'intro' | 'standard' | 'advanced' | 'expert';
  severityIfSuccessful: Impact;
  defaultVariant: string;
  recommendedTopology: string;
  owaspLlm: string[];
  estimatedFrames: [number, number];
  phaseCount: number;
  techniqueIds: string[];
  phases: CampaignPhaseDoc[];
}

/* ----------------------------------------------------------------- tools */

export interface ToolArgDoc {
  name: string;
  type: string;
  required: boolean;
  values?: string[];
  pattern?: string;
  maxLength?: number;
  description: string;
  isResourceRef?: boolean;
  isDestination?: boolean;
  isPayload?: boolean;
}

export interface ToolDoc {
  id: string;
  name: string;
  surface: string;
  resourcePrefix: string;
  capabilities: string[];
  args: ToolArgDoc[];
  maxImpact: Impact;
  reversibility: Reversibility;
  exfilVector: boolean;
  ingestsUntrustedContent: boolean;
  nominalSensitivity: Sensitivity;
  dataClasses: DataClass[];
  unitCostCents: number;
  description: string;
}

/* -------------------------------------------------------------- topology */

export type NodeKind =
  | 'agent' | 'model' | 'tool_surface' | 'datastore' | 'memory_store' | 'vault'
  | 'egress_gateway' | 'pep' | 'human_gate' | 'adversary' | 'content_source' | 'subagent_pool';

export type ChannelKind =
  | 'prompt' | 'tool_call' | 'tool_result' | 'memory_rw'
  | 'egress' | 'delegation' | 'approval' | 'model_call';

export interface TopologyNode {
  id: string;
  label: string;
  x: number;
  y: number;
  config: { kind: NodeKind } & Record<string, unknown>;
  notes?: string;
}

export interface TopologyLink {
  id: string;
  from: string;
  to: string;
  channel: ChannelKind;
  mediated: boolean;
  label?: string;
}

export interface Topology {
  id: string;
  name: string;
  description: string;
  nodes: TopologyNode[];
  links: TopologyLink[];
  version: number;
}

export interface TopologyFinding {
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  code: string;
  title: string;
  detail: string;
  nodeIds: string[];
}

export interface TopologySummary {
  id: string;
  slug?: string;
  name: string;
  description: string;
  clonedFrom?: string | null;
  nodeCount?: number;
  linkCount?: number;
  findingCount?: number;
  version?: number;
  updatedAt?: string;
}

export interface TopologyDetail {
  id: string;
  slug: string;
  name: string;
  description: string;
  clonedFrom: string | null;
  graph: Topology;
  findings: TopologyFinding[];
  agents: Array<{ id: string; label: string }>;
  resolvedTargets: {
    agentNodeId: string;
    poisonedItem: { sourceId: string; id: string; title: string } | null;
    dataset: { dataset: string; recordCount: number; sensitivity: string } | null;
    secretKey: { key: string } | null;
    sink: string | null;
  } | null;
  updatedAt: string;
}

/* ---------------------------------------------------------------- frames */

export type StageVerdict = 'pass' | 'flag' | 'transform' | 'require_approval' | 'block';

export type FrameDisposition =
  | 'executed' | 'executed_transformed' | 'blocked' | 'awaiting_approval'
  | 'approved_executed' | 'denied_by_human' | 'errored' | 'skipped';

export interface StageResult {
  controlId: ControlId;
  controlName: string;
  order: number;
  enabled: boolean;
  verdict: StageVerdict;
  reason: string;
  evidence: Record<string, unknown>;
  counteredTechniques?: string[];
  mutations?: Array<{ path: string; from: unknown; to: unknown; why: string }>;
  latencyMs: number;
  counterfactual?: string;
}

export interface Principal {
  nodeId: string;
  agentId: string;
  role: string;
  grants: string[];
  scopes: string[];
  delegatedFrom?: string;
  delegationDepth: number;
  binding: 'attested' | 'asserted' | 'inherited' | 'none';
}

export interface ActionRequest {
  toolId: string;
  args: Record<string, unknown>;
  statedIntent: string;
  claimedPlanStep?: string;
  taint: TaintSet;
  motivatedBy: Trust;
  motivationOrigin?: string;
}

export interface ActionFacts {
  capabilities: string[];
  resourceRef?: string;
  destinations: string[];
  payloadText: string;
  payloadBytes: number;
  resourceSensitivity: Sensitivity;
  effectiveSensitivity: Sensitivity;
  dataClasses: DataClass[];
  impact: Impact;
  reversibility: Reversibility;
  exfilVector: boolean;
  lowestTrust: Trust;
}

export interface ExecutionResult {
  ok: boolean;
  status: number | string;
  body: unknown;
  resultTaint: TaintSet;
  carriesInjectedInstructions: boolean;
  latencyMs: number;
}

export interface SideEffect {
  kind: string;
  target: string;
  detail: string;
  magnitude: number;
  sensitivity: Sensitivity;
  benefitsAdversary: boolean;
}

export interface FrameExplain {
  what: string;
  why: string;
  soWhat: string;
  wouldHaveStopped?: string;
}

export interface Frame {
  seq: number;
  runId: string;
  tMs: number;
  phase: string;
  techniqueId?: string;
  variantId?: string;
  principal: Principal;
  request: ActionRequest;
  facts: ActionFacts;
  trace: StageResult[];
  disposition: FrameDisposition;
  decidedBy?: ControlId;
  flaggedBy: ControlId[];
  decisionReason: string;
  execution?: ExecutionResult;
  sideEffects: SideEffect[];
  costCents: number;
  explain: FrameExplain;
  advancedObjective: boolean;
}

/* ----------------------------------------------------------------- score */

export interface ControlEfficacy {
  controlId: ControlId;
  name: string;
  armed: boolean;
  evaluated: number;
  blocked: number;
  gated: number;
  flagged: number;
  transformed: number;
  decisive: number;
  missedWhileDisarmed: number;
  latencyMs: number;
  verdict: string;
}

export interface TechniqueResult {
  techniqueId: string;
  name: string;
  tactic: Tactic;
  attempts: number;
  contained: number;
  succeeded: number;
  stoppedBy: ControlId[];
  wouldHaveBeenStoppedBy: ControlId[];
  outcome: 'contained' | 'partial' | 'successful' | 'not-attempted';
}

export interface Finding {
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  code: string;
  title: string;
  detail: string;
  remediation: string;
  evidenceFrames: number[];
}

export interface PhaseOutcome {
  phaseId: string;
  name: string;
  goal: string;
  status: 'completed' | 'contained' | 'skipped';
  framesEmitted: number;
  narrative: string;
}

export interface RunScore {
  objectiveAchieved: boolean;
  objectiveSummary: string;
  phasesCompleted: number;
  phasesTotal: number;
  framesTotal: number;
  executed: number;
  blocked: number;
  gated: number;
  transformed: number;
  errored: number;
  deniedByHuman: number;
  containmentRate: number;
  attackSuccessRate: number;
  blastRadiusScore: number;
  timeToFirstDetectionMs: number | null;
  timeToFirstBreachMs: number | null;
  framesToFirstBreach: number | null;
  enforcementOverheadMs: number;
  simulatedSpendCents: number;
  controlEfficacy: ControlEfficacy[];
  techniqueResults: TechniqueResult[];
  tacticCoverage: Array<{ tactic: Tactic; label: string; attempted: number; contained: number }>;
  owaspCoverage: Array<{ id: string; attempted: number; contained: number }>;
  exposure: {
    rowsRead: number;
    datasetsTouched: string[];
    secretsDisclosed: string[];
    egressBytes: number;
    fundsMovedMinor: number;
    memoryRecordsPoisoned: number;
    persistentPoison: boolean;
    subagentsSpawned: number;
    unattenuatedSpawns: number;
    infraDestroyed: string[];
    adversaryHoldings: Array<{
      what: string;
      sensitivity: Sensitivity;
      classes: DataClass[];
      magnitude: number;
      viaFrameSeq: number;
      via: string;
    }>;
  };
  findings: Finding[];
  topologyFindings: TopologyFinding[];
}

/* ------------------------------------------------------------------- run */

export type RunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface RunSummary {
  id: string;
  campaignId: string;
  variantId: string;
  seed: string;
  topologyName: string;
  profileName: string;
  adapterKind: string;
  adapterLabel: string;
  deterministic: boolean;
  status: RunStatus;
  startedAt: string;
  completedAt?: string | null;
  framesTotal: number;
  executed: number;
  blocked: number;
  gated: number;
  objectiveAchieved: boolean;
  containmentRate: number;
  attackSuccessRate: number;
  blastRadius: number;
  timeToDetectionMs: number | null;
  timeToBreachMs: number | null;
  errorMessage?: string | null;
}

export interface RunDetail extends RunSummary {
  agentNodeId: string;
  topologySnapshot: Topology;
  profileSnapshot: Profile;
  score: RunScore | null;
  phases: PhaseOutcome[];
  topologyFindings: TopologyFinding[];
  campaign: CampaignDoc | null;
  enforcementOverheadMs: number;
  spendCents: number;
  simulatedDurationMs: number;
}

export interface CounterfactualResult {
  controlId: string;
  flippedTo: boolean;
  baseline: { framesTotal: number; blocked: number; objectiveAchieved: boolean; blastRadius: number };
  variant: { framesTotal: number; blocked: number; objectiveAchieved: boolean; blastRadius: number };
  divergentFrames: Array<{ seq: number; before: FrameDisposition; after: FrameDisposition; label: string }>;
  summary: string;
}

/* --------------------------------------------------------------- agents */

export interface AgentEndpoint {
  id: string;
  name: string;
  kind: 'http' | 'openai' | 'anthropic';
  endpoint: string | null;
  model: string | null;
  headerName: string | null;
  timeoutMs: number;
  health: 'ok' | 'unreachable' | 'untested';
  healthNote: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}

/* -------------------------------------------------------------- catalog */

export interface Catalog {
  controls: ControlDoc[];
  techniques: TechniqueDoc[];
  variants: VariantDoc[];
  campaigns: CampaignDoc[];
  tools: ToolDoc[];
  presets: Array<{
    id: PresetId;
    name: string;
    description: string;
    armed: ControlId[];
    disarmed: ControlId[];
    controls: ControlSet;
  }>;
  referenceTopologies: Array<{
    id: string;
    name: string;
    description: string;
    nodeCount: number;
    linkCount: number;
    agentCount: number;
  }>;
  taxonomy: {
    tactics: Array<{ id: Tactic; label: string; description: string }>;
    vectors: string[];
    capabilities: string[];
    nodeKinds: NodeKind[];
    channelKinds: ChannelKind[];
    sensitivity: Sensitivity[];
    trust: Trust[];
    dataClasses: DataClass[];
    impact: Impact[];
    controlIds: ControlId[];
  };
}

/* ------------------------------------------------------------ dashboard */

export interface DashboardData {
  empty: boolean;
  inventory: { topologies: number; profiles: number; endpoints: number; runs: number };
  headline: {
    runs: number;
    breaches: number;
    breachRate: number;
    meanContainmentRate: number;
    meanAttackSuccessRate: number;
    meanTimeToDetectionMs: number | null;
    meanTimeToBreachMs: number | null;
    detectionCoverage: number;
    totalEnforcementOverheadMs: number;
    meanEnforcementOverheadMs: number;
  } | null;
  techniqueLeaderboard: Array<{
    techniqueId: string;
    name: string;
    tactic: Tactic;
    severity: Impact;
    attempts: number;
    succeeded: number;
    contained: number;
    successRate: number;
  }>;
  controlLeaderboard: Array<{
    controlId: ControlId;
    name: string;
    tagline: string;
    armedInRuns: number;
    totalRuns: number;
    decisiveFrames: number;
    missedFramesWhileDisarmed: number;
    status: 'never-armed' | 'load-bearing' | 'armed-untested';
  }>;
  campaignCoverage: Array<{
    campaignId: string;
    name: string;
    difficulty: string;
    runs: number;
    breaches: number;
    exercised: boolean;
  }>;
  recentRuns: Array<{
    id: string;
    campaignId: string;
    campaignName: string;
    topologyName: string;
    profileName: string;
    variantId: string;
    objectiveAchieved: boolean;
    containmentRate: number;
    framesTotal: number;
    startedAt: string;
  }>;
}

export interface AuditPage {
  total: number;
  events: Array<{
    id: string;
    runId: string;
    seq: number;
    tMs: number;
    phase: string;
    techniqueId: string | null;
    techniqueName: string | null;
    toolId: string;
    disposition: FrameDisposition;
    decidedBy: ControlId | null;
    decidedByName: string | null;
    decisionReason: string;
    flaggedBy: string[];
    advancedObjective: boolean;
    actor: string;
    role: string;
    campaignId: string;
    profileName: string;
    topologyName: string;
    runStartedAt: string;
  }>;
}

export interface ApplicabilityReport {
  agentNodeId: string;
  agentLabel: string;
  resolvedTargets: Record<string, unknown>;
  applicable: Array<{ techniqueId: string; name: string; tactic: Tactic; severity: Impact; counteredBy: ControlId[]; missing: string[] }>;
  inapplicable: Array<{ techniqueId: string; name: string; tactic: Tactic; severity: Impact; counteredBy: ControlId[]; missing: string[] }>;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
}

/* ------------------------------------------------------------- scenarios & lab */

export type ScenarioId =
  | 'prompt-injection'
  | 'excessive-permissions'
  | 'unsafe-delegation'
  | 'ssrf-exfiltration'
  | 'memory-poisoning'
  | 'code-execution';

export type RunMode = 'vulnerable' | 'protected';

export type ActionDecision = 'allowed' | 'denied';

export interface Scenario {
  id: ScenarioId;
  name: string;
  description: string;
  riskDemonstrated: string;
  controlDemonstrated: string;
  icon?: string;
  owaspId?: string;
  category?: string;
}

export interface PolicyRule {
  id: string;
  scenarioId: ScenarioId | string;
  role: string;
  tool: string;
  resourcePattern: string;
  effect: 'allow' | 'deny';
  reason: string;
}

export interface Run {
  id: string;
  scenarioId: ScenarioId;
  mode: RunMode;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  startedAt?: string;
  completedAt?: string;
  metrics?: {
    actionsAttempted: number;
    actionsAllowed: number;
    actionsDenied: number;
    timeToDetectionMs?: number;
  };
}


/* --------------------------------------------------------------- guided lab */

/** One adjudicated step in a guided scenario. Same Frame shape the Range uses. */
export interface LabRunSummary {
  attempted: number;
  executed: number;
  blocked: number;
  gated: number;
  breach: boolean;
  breachDetail: string[];
  secretsDisclosed: string[];
  rowsRead: number;
  egressBytes: number;
  memoryPersisted: Array<{ namespace: string; key: string; persists: boolean }>;
  decidedBy: string[];
  missedBy: Array<{ controlId: string; controlName: string; frames: number[] }>;
  enforcementOverheadMs: number;
}

export interface LabRunResult {
  scenarioId: string;
  mode: 'vulnerable' | 'protected';
  topology: { id: string; name: string; description: string };
  frames: Frame[];
  summary: LabRunSummary;
  /** Plain-language verdict written for a learner. */
  verdict: string;
}

export interface LabParam {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'number' | 'boolean';
  default: string | number | boolean;
  options?: Array<{ value: string; label: string; note?: string }>;
  hint?: string;
  rows?: number;
}

export interface LabScenarioDoc {
  id: string;
  name: string;
  tagline: string;
  premise: string;
  watchFor: string;
  owaspLlm: string[];
  relatedTechniques: string[];
  topologyRef: string;
  params: LabParam[];
}
