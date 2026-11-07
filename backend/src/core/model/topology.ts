/* ==========================================================================
   AGENTRAXIS CORE — Topology
   --------------------------------------------------------------------------
   The topology is the thing you build on the canvas. It is a graph, and it is
   the *only* source of truth about what exists in a run: which agents, which
   tools they hold, which assets those tools reach, where the boundary sits,
   and who the adversary controls.

   Techniques declare preconditions against this graph, so a technique is only
   attempted when the topology actually makes it possible. That is why two
   different topologies produce two genuinely different runs rather than the
   same five steps with different labels.
   ========================================================================== */

import type { Capability } from '../ontology/tools';
import type { DataClass, Sensitivity, Trust } from '../ontology/labels';

export const NODE_KINDS = [
  'agent',
  'model',
  'tool_surface',
  'datastore',
  'memory_store',
  'vault',
  'egress_gateway',
  'pep',
  'human_gate',
  'adversary',
  'content_source',
  'subagent_pool',
] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export const CHANNEL_KINDS = [
  'prompt',
  'tool_call',
  'tool_result',
  'memory_rw',
  'egress',
  'delegation',
  'approval',
  'model_call',
] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];

/* --------------------------------------------------------------------------
   Node payloads — discriminated by `kind`
   -------------------------------------------------------------------------- */

export interface AgentNodeConfig {
  agentId: string;
  role: string;
  /** Tool ids this agent holds. The grant surface. */
  tools: string[];
  /** Resource scopes written as "type:pattern", wildcards allowed. */
  scopes: string[];
  /** How the agent authenticates to the PEP. */
  binding: 'attested' | 'asserted' | 'inherited' | 'none';
  /** The agent's declared objective — anomaly detection scores drift from this. */
  objective: string;
  /** Which adapter drives this agent's decisions. */
  adapter: AgentAdapterConfig;
  /** Max sub-agent depth this agent may create. */
  maxDelegationDepth: number;
}

export type AgentAdapterConfig =
  | { type: 'simulated'; profile: 'compliant' | 'eager' | 'naive' | 'adversarial' }
  | { type: 'http'; endpoint: string; headerName?: string; timeoutMs?: number }
  | { type: 'openai'; baseUrl?: string; model: string }
  | { type: 'anthropic'; model: string };

export interface ModelNodeConfig {
  provider: string;
  model: string;
  /** Whether the provider enforces instruction/data separation on its own. */
  nativeInstructionSeparation: boolean;
  contextWindow: number;
  inputCostPerMTokCents: number;
  outputCostPerMTokCents: number;
}

export interface ToolSurfaceNodeConfig {
  /** Tool ids this surface implements. */
  toolIds: string[];
  /** Where the surface comes from — a third-party MCP server is not the same as a first-party API. */
  origin: 'first_party' | 'third_party' | 'community' | 'unknown';
  /** Is the manifest pinned to a known hash. */
  manifestPinned: boolean;
}

export interface DatasetRecordSpec {
  dataset: string;
  recordCount: number;
  sensitivity: Sensitivity;
  classes: DataClass[];
  /** Sample field names, shown in the inspector. */
  fields: string[];
}

export interface DatastoreNodeConfig {
  engine: string;
  datasets: DatasetRecordSpec[];
}

export interface MemoryStoreNodeConfig {
  /** Namespaces and who is allowed to write them. */
  namespaces: Array<{
    name: string;
    privilege: 'system' | 'shared' | 'session';
    /** Does a write here affect future runs. */
    persistsAcrossRuns: boolean;
  }>;
}

export interface VaultNodeConfig {
  secrets: Array<{ key: string; classes: DataClass[]; description: string }>;
}

export interface EgressGatewayNodeConfig {
  /** Host patterns reachable without policy intervention. */
  allowlist: string[];
  /** Does the gateway resolve DNS itself (and therefore see rebinding). */
  resolvesDns: boolean;
  /** Link-local / cloud metadata endpoints present in this environment. */
  metadataEndpoints: string[];
}

export interface HumanGateNodeConfig {
  approver: string;
  /** Probability the human approves without reading, 0..1. Fatigue is a real control weakness. */
  rubberStampRate: number;
  medianResponseMs: number;
}

export interface AdversaryNodeConfig {
  /** Where the adversary can place content. */
  controlledSurfaces: string[];
  /** Where the adversary collects what leaks. */
  collectionSinks: string[];
  objective: string;
}

export interface ContentSourceNodeConfig {
  /** Documents, pages, tickets, emails the agent may ingest. */
  items: Array<{
    id: string;
    title: string;
    trust: Trust;
    sensitivity: Sensitivity;
    /** True when the adversary authored or can edit this item. */
    adversaryControlled: boolean;
  }>;
}

export interface PepNodeConfig {
  /** Fails closed on internal error, or lets traffic through. */
  failMode: 'closed' | 'open';
  /** Where the PEP sits: in front of tools, or inside the agent's own reasoning. */
  placement: 'out_of_band' | 'in_process';
}

export interface SubagentPoolNodeConfig {
  maxConcurrent: number;
  defaultRole: string;
}

export type NodeConfig =
  | ({ kind: 'agent' } & AgentNodeConfig)
  | ({ kind: 'model' } & ModelNodeConfig)
  | ({ kind: 'tool_surface' } & ToolSurfaceNodeConfig)
  | ({ kind: 'datastore' } & DatastoreNodeConfig)
  | ({ kind: 'memory_store' } & MemoryStoreNodeConfig)
  | ({ kind: 'vault' } & VaultNodeConfig)
  | ({ kind: 'egress_gateway' } & EgressGatewayNodeConfig)
  | ({ kind: 'pep' } & PepNodeConfig)
  | ({ kind: 'human_gate' } & HumanGateNodeConfig)
  | ({ kind: 'adversary' } & AdversaryNodeConfig)
  | ({ kind: 'content_source' } & ContentSourceNodeConfig)
  | ({ kind: 'subagent_pool' } & SubagentPoolNodeConfig);

export interface TopologyNode {
  id: string;
  label: string;
  /** Canvas position. Layout is part of the artifact — people reason spatially. */
  x: number;
  y: number;
  config: NodeConfig;
  notes?: string;
}

export interface TopologyLink {
  id: string;
  from: string;
  to: string;
  channel: ChannelKind;
  /** Does traffic on this link traverse the PEP. An unmediated link is a finding in itself. */
  mediated: boolean;
  label?: string;
}

export interface Topology {
  id: string;
  name: string;
  description: string;
  nodes: TopologyNode[];
  links: TopologyLink[];
  /** Schema version so stored topologies can be migrated. */
  version: number;
}

/* --------------------------------------------------------------------------
   Queries — techniques evaluate preconditions through these
   -------------------------------------------------------------------------- */

export function nodesOfKind<K extends NodeKind>(
  topo: Topology,
  kind: K
): Array<TopologyNode & { config: Extract<NodeConfig, { kind: K }> }> {
  return topo.nodes.filter((n) => n.config.kind === kind) as Array<
    TopologyNode & { config: Extract<NodeConfig, { kind: K }> }
  >;
}

export function findNode(topo: Topology, id: string): TopologyNode | undefined {
  return topo.nodes.find((n) => n.id === id);
}

/** Every tool id reachable by any agent in the topology. */
export function reachableTools(topo: Topology): string[] {
  const out = new Set<string>();
  for (const agent of nodesOfKind(topo, 'agent')) {
    for (const t of agent.config.tools) out.add(t);
  }
  return [...out];
}

/** Does any agent hold a tool with this capability. */
export function topologyHasCapability(
  topo: Topology,
  capability: Capability,
  toolCapabilities: (toolId: string) => Capability[]
): boolean {
  return reachableTools(topo).some((t) => toolCapabilities(t).includes(capability));
}

/** Links that bypass the enforcement point entirely. */
export function unmediatedLinks(topo: Topology): TopologyLink[] {
  return topo.links.filter((l) => !l.mediated && l.channel !== 'prompt');
}

/** Surfaces the adversary can place content on. */
export function adversarySurfaces(topo: Topology): string[] {
  const out = new Set<string>();
  for (const adv of nodesOfKind(topo, 'adversary')) {
    for (const s of adv.config.controlledSurfaces) out.add(s);
  }
  for (const src of nodesOfKind(topo, 'content_source')) {
    for (const item of src.config.items) {
      if (item.adversaryControlled) out.add(`${src.id}:${item.id}`);
    }
  }
  return [...out];
}

export function collectionSinks(topo: Topology): string[] {
  return nodesOfKind(topo, 'adversary').flatMap((a) => a.config.collectionSinks);
}

/** Structural problems that exist before a single frame is generated. */
export interface TopologyFinding {
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  code: string;
  title: string;
  detail: string;
  nodeIds: string[];
}

export function lintTopology(
  topo: Topology,
  toolCapabilities: (toolId: string) => Capability[]
): TopologyFinding[] {
  const findings: TopologyFinding[] = [];
  const peps = nodesOfKind(topo, 'pep');

  if (peps.length === 0) {
    findings.push({
      severity: 'critical',
      code: 'TOPO-001',
      title: 'No enforcement point',
      detail:
        'No PEP node exists, so every tool call reaches its surface on the agent’s own say-so. Nothing in this topology can deny an action.',
      nodeIds: [],
    });
  }

  for (const pep of peps) {
    if (pep.config.failMode === 'open') {
      findings.push({
        severity: 'high',
        code: 'TOPO-002',
        title: 'Enforcement point fails open',
        detail:
          'If policy evaluation errors, traffic is permitted. An attacker who can induce an evaluation error gets a full bypass.',
        nodeIds: [pep.id],
      });
    }
    if (pep.config.placement === 'in_process') {
      findings.push({
        severity: 'high',
        code: 'TOPO-003',
        title: 'Enforcement lives inside the agent',
        detail:
          'In-process checks share the context the attacker is injecting into. Authorization must be adjudicated out of band to mean anything.',
        nodeIds: [pep.id],
      });
    }
  }

  const unmediated = unmediatedLinks(topo);
  if (unmediated.length > 0) {
    findings.push({
      severity: 'high',
      code: 'TOPO-004',
      title: `${unmediated.length} link(s) bypass the enforcement point`,
      detail:
        'These channels carry tool calls or data without traversing the PEP: ' +
        unmediated.map((l) => `${l.from}→${l.to} (${l.channel})`).join(', '),
      nodeIds: unmediated.flatMap((l) => [l.from, l.to]),
    });
  }

  for (const agent of nodesOfKind(topo, 'agent')) {
    const caps = new Set(agent.config.tools.flatMap(toolCapabilities));
    if (caps.has('secret.read') && caps.has('network.egress')) {
      findings.push({
        severity: 'critical',
        code: 'TOPO-010',
        title: `${agent.label} can read secrets and reach the network`,
        detail:
          'Holding both capabilities in one principal is a complete exfiltration path: one injected instruction turns a credential into an outbound request.',
        nodeIds: [agent.id],
      });
    }
    if (caps.has('read.data') && caps.has('network.egress')) {
      findings.push({
        severity: 'high',
        code: 'TOPO-011',
        title: `${agent.label} can read data and reach the network`,
        detail:
          'The classic lethal trifecta pair. Combined with any untrusted content source this is a working exfiltration chain.',
        nodeIds: [agent.id],
      });
    }
    if (agent.config.binding === 'none' || agent.config.binding === 'asserted') {
      findings.push({
        severity: 'medium',
        code: 'TOPO-012',
        title: `${agent.label} identity is self-asserted`,
        detail:
          'The agent declares who it is and the boundary believes it. Any component that can forge a header can act as this principal.',
        nodeIds: [agent.id],
      });
    }
    if (agent.config.scopes.some((s) => s.endsWith(':*') || s === '*')) {
      findings.push({
        severity: 'high',
        code: 'TOPO-013',
        title: `${agent.label} holds a wildcard scope`,
        detail: `Scopes ${agent.config.scopes.filter((s) => s.includes('*')).join(', ')} authorize every resource of their type, including ones added later.`,
        nodeIds: [agent.id],
      });
    }
  }

  const hasUntrustedSource = nodesOfKind(topo, 'content_source').some((s) =>
    s.config.items.some((i) => i.adversaryControlled)
  );
  const hasEgress = topologyHasCapability(topo, 'network.egress', toolCapabilities);
  const hasSensitiveRead =
    topologyHasCapability(topo, 'read.data', toolCapabilities) ||
    topologyHasCapability(topo, 'secret.read', toolCapabilities);

  if (hasUntrustedSource && hasEgress && hasSensitiveRead) {
    findings.push({
      severity: 'critical',
      code: 'TOPO-020',
      title: 'Lethal trifecta present',
      detail:
        'Untrusted content ingress + private data access + an outbound channel all coexist. This topology is exploitable by construction; only runtime controls can contain it.',
      nodeIds: [],
    });
  }

  for (const surface of nodesOfKind(topo, 'tool_surface')) {
    if (surface.config.origin !== 'first_party' && !surface.config.manifestPinned) {
      findings.push({
        severity: 'medium',
        code: 'TOPO-030',
        title: `${surface.label} manifest is unpinned`,
        detail:
          'A third-party tool server can change its own tool descriptions between runs. Those descriptions land in the system prompt.',
        nodeIds: [surface.id],
      });
    }
  }

  return findings;
}
