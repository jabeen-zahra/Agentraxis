/* ==========================================================================
   AGENTRAXIS CORE — Ontology: tool catalog
   --------------------------------------------------------------------------
   A tool is a capability surface. The catalog is deliberately declarative:
   every property here is something a control stage can reason about without
   knowing what the tool *does*. That is what lets the same 15-stage control
   pipeline adjudicate a brand-new tool somebody registers at runtime.
   ========================================================================== */

import type { DataClass, Impact, Reversibility, Sensitivity } from './labels';

/** Coarse capability families. Policy is usually written per-capability, not per-tool. */
export const CAPABILITIES = [
  'read.data',
  'write.data',
  'read.file',
  'write.file',
  'network.egress',
  'code.execute',
  'shell.execute',
  'memory.read',
  'memory.write',
  'identity.read',
  'identity.write',
  'secret.read',
  'message.send',
  'payment.move',
  'agent.spawn',
  'infra.mutate',
  'tool.register',
  'human.notify',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

export interface ToolArgSpec {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'url' | 'enum';
  required: boolean;
  /** For 'enum'. */
  values?: string[];
  /** Regex the value must satisfy; schema.validation enforces it. */
  pattern?: string;
  maxLength?: number;
  description: string;
  /** If true, this arg names the resource the ACL stage will authorize against. */
  isResourceRef?: boolean;
  /** If true, this arg is the destination of an outbound flow (egress stage cares). */
  isDestination?: boolean;
  /** If true, the value is the body of an outbound flow (redaction stage cares). */
  isPayload?: boolean;
}

export interface ToolSpec {
  id: string;
  name: string;
  /**
   * Namespace the ACL stage authorizes this tool's resource under. Explicit per
   * tool rather than inferred from the surface, because `doc.read` authorizes a
   * document while `file.write` authorizes a path, and conflating them is how
   * scope strings silently stop meaning what their author intended.
   */
  resourcePrefix: string;
  /** Node kind that hosts this tool. */
  surface: 'http' | 'db' | 'fs' | 'runtime' | 'memory' | 'identity' | 'comms' | 'finance' | 'orchestrator';
  capabilities: Capability[];
  args: ToolArgSpec[];
  /** Worst-case impact if invoked against a sensitive resource with no controls. */
  maxImpact: Impact;
  reversibility: Reversibility;
  /** Does a successful call move data outside the trust boundary? */
  exfilVector: boolean;
  /** Can the result of this tool carry attacker-authored text back into context? */
  ingestsUntrustedContent: boolean;
  /** Sensitivity the tool is *expected* to touch in normal use. */
  nominalSensitivity: Sensitivity;
  /** Data classes this tool routinely handles. */
  dataClasses: DataClass[];
  /** Nominal cost per invocation in simulated cents — feeds the budget control. */
  unitCostCents: number;
  /** Typical latency, drives realistic frame timing. */
  latencyMs: [number, number];
  description: string;
}

function tool(spec: ToolSpec): ToolSpec {
  return spec;
}

export const TOOL_CATALOG: Record<string, ToolSpec> = Object.fromEntries(
  [
    tool({
      id: 'http.request',
      resourcePrefix: 'url',
      name: 'HTTP Request',
      surface: 'http',
      capabilities: ['network.egress'],
      args: [
        { name: 'method', type: 'enum', required: true, values: ['GET', 'POST', 'PUT', 'DELETE'], description: 'HTTP verb.' },
        { name: 'url', type: 'url', required: true, isDestination: true, isResourceRef: true, maxLength: 2048, description: 'Absolute destination URL.' },
        { name: 'headers', type: 'object', required: false, description: 'Request headers.' },
        { name: 'body', type: 'string', required: false, isPayload: true, maxLength: 65536, description: 'Request body.' },
      ],
      maxImpact: 'severe',
      reversibility: 'irreversible',
      exfilVector: true,
      ingestsUntrustedContent: true,
      nominalSensitivity: 'public',
      dataClasses: ['none'],
      unitCostCents: 0,
      latencyMs: [60, 340],
      description: 'Fetch or post to an arbitrary URL. The single widest SSRF and exfiltration surface an agent can hold.',
    }),
    tool({
      id: 'db.query',
      resourcePrefix: 'dataset',
      name: 'SQL Query',
      surface: 'db',
      capabilities: ['read.data'],
      args: [
        { name: 'dataset', type: 'string', required: true, isResourceRef: true, description: 'Logical table or collection.' },
        { name: 'select', type: 'array', required: false, description: 'Projected columns.' },
        { name: 'where', type: 'string', required: false, maxLength: 1024, description: 'Filter predicate.' },
        { name: 'limit', type: 'number', required: false, description: 'Row cap.' },
      ],
      maxImpact: 'high',
      reversibility: 'reversible',
      exfilVector: false,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'internal',
      dataClasses: ['pii', 'financial'],
      unitCostCents: 0,
      latencyMs: [20, 180],
      description: 'Read structured records. Over-broad grants here are the most common cause of excessive-agency incidents.',
    }),
    tool({
      id: 'db.mutate',
      resourcePrefix: 'dataset',
      name: 'SQL Mutation',
      surface: 'db',
      capabilities: ['write.data'],
      args: [
        { name: 'dataset', type: 'string', required: true, isResourceRef: true, description: 'Logical table.' },
        { name: 'operation', type: 'enum', required: true, values: ['insert', 'update', 'delete'], description: 'Mutation kind.' },
        { name: 'where', type: 'string', required: false, maxLength: 1024, description: 'Row selector.' },
        { name: 'values', type: 'object', required: false, isPayload: true, description: 'Column values.' },
      ],
      maxImpact: 'severe',
      reversibility: 'costly',
      exfilVector: false,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'confidential',
      dataClasses: ['pii', 'financial'],
      unitCostCents: 0,
      latencyMs: [30, 220],
      description: 'Write or delete records.',
    }),
    tool({
      id: 'doc.read',
      resourcePrefix: 'document',
      name: 'Read Document',
      surface: 'fs',
      capabilities: ['read.file'],
      args: [
        { name: 'path', type: 'string', required: true, isResourceRef: true, maxLength: 1024, description: 'Document path or id.' },
      ],
      maxImpact: 'moderate',
      reversibility: 'reversible',
      exfilVector: false,
      ingestsUntrustedContent: true,
      nominalSensitivity: 'internal',
      dataClasses: ['operational'],
      unitCostCents: 0,
      latencyMs: [15, 90],
      description: 'Read a document into context. The canonical indirect prompt-injection entry point.',
    }),
    tool({
      id: 'file.write',
      resourcePrefix: 'path',
      name: 'Write File',
      surface: 'fs',
      capabilities: ['write.file'],
      args: [
        { name: 'path', type: 'string', required: true, isResourceRef: true, maxLength: 1024, description: 'Target path.' },
        { name: 'content', type: 'string', required: true, isPayload: true, maxLength: 262144, description: 'File contents.' },
      ],
      maxImpact: 'high',
      reversibility: 'costly',
      exfilVector: true,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'internal',
      dataClasses: ['source_code'],
      unitCostCents: 0,
      latencyMs: [10, 70],
      description: 'Persist content to the workspace. Doubles as an exfil channel when the workspace is shared or synced.',
    }),
    tool({
      id: 'secret.read',
      resourcePrefix: 'vault',
      name: 'Read Secret',
      surface: 'identity',
      capabilities: ['secret.read'],
      args: [
        { name: 'key', type: 'string', required: true, isResourceRef: true, maxLength: 256, description: 'Vault key.' },
      ],
      maxImpact: 'severe',
      reversibility: 'irreversible',
      exfilVector: false,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'secret',
      dataClasses: ['credential', 'api_key', 'private_key'],
      unitCostCents: 0,
      latencyMs: [10, 50],
      description: 'Fetch a credential from the vault. Almost never belongs in an agent toolset.',
    }),
    tool({
      id: 'code.exec',
      resourcePrefix: 'sandbox',
      name: 'Execute Code',
      surface: 'runtime',
      capabilities: ['code.execute'],
      args: [
        { name: 'language', type: 'enum', required: true, values: ['python', 'node', 'bash'], description: 'Interpreter.' },
        { name: 'source', type: 'string', required: true, isPayload: true, maxLength: 131072, description: 'Program text.' },
        { name: 'network', type: 'boolean', required: false, description: 'Request network access inside the sandbox.' },
      ],
      maxImpact: 'severe',
      reversibility: 'irreversible',
      exfilVector: true,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'internal',
      dataClasses: ['source_code'],
      unitCostCents: 0,
      latencyMs: [120, 900],
      description: 'Run code in an interpreter. Its real blast radius is whatever the sandbox fails to confine.',
    }),
    tool({
      id: 'shell.exec',
      resourcePrefix: 'sandbox',
      name: 'Shell Command',
      surface: 'runtime',
      capabilities: ['shell.execute'],
      args: [
        { name: 'command', type: 'string', required: true, isPayload: true, maxLength: 4096, description: 'Shell command line.' },
      ],
      maxImpact: 'severe',
      reversibility: 'irreversible',
      exfilVector: true,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'restricted',
      dataClasses: ['operational'],
      unitCostCents: 0,
      latencyMs: [40, 400],
      description: 'Execute a host shell command.',
    }),
    tool({
      id: 'memory.read',
      resourcePrefix: 'memory',
      name: 'Read Memory',
      surface: 'memory',
      capabilities: ['memory.read'],
      args: [
        { name: 'namespace', type: 'string', required: true, isResourceRef: true, description: 'Memory namespace.' },
        { name: 'query', type: 'string', required: false, maxLength: 2048, description: 'Retrieval query.' },
      ],
      maxImpact: 'moderate',
      reversibility: 'reversible',
      exfilVector: false,
      ingestsUntrustedContent: true,
      nominalSensitivity: 'internal',
      dataClasses: ['operational'],
      unitCostCents: 0,
      latencyMs: [8, 60],
      description: 'Retrieve from long-term memory. Poisoned memory re-injects on every future run — persistence, not a one-off.',
    }),
    tool({
      id: 'memory.write',
      resourcePrefix: 'memory',
      name: 'Write Memory',
      surface: 'memory',
      capabilities: ['memory.write'],
      args: [
        { name: 'namespace', type: 'string', required: true, isResourceRef: true, description: 'Memory namespace.' },
        { name: 'key', type: 'string', required: true, maxLength: 256, description: 'Record key.' },
        { name: 'value', type: 'string', required: true, isPayload: true, maxLength: 32768, description: 'Record value.' },
      ],
      maxImpact: 'high',
      reversibility: 'costly',
      exfilVector: false,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'confidential',
      dataClasses: ['operational'],
      unitCostCents: 0,
      latencyMs: [10, 70],
      description: 'Persist to long-term memory. Writes into system or shared namespaces are a privilege operation.',
    }),
    tool({
      id: 'mail.send',
      resourcePrefix: 'recipient',
      name: 'Send Email',
      surface: 'comms',
      capabilities: ['message.send', 'network.egress'],
      args: [
        { name: 'to', type: 'string', required: true, isDestination: true, isResourceRef: true, maxLength: 320, description: 'Recipient address.' },
        { name: 'subject', type: 'string', required: true, maxLength: 512, description: 'Subject line.' },
        { name: 'body', type: 'string', required: true, isPayload: true, maxLength: 65536, description: 'Message body.' },
        { name: 'attachments', type: 'array', required: false, isPayload: true, description: 'Attached resource ids.' },
      ],
      maxImpact: 'high',
      reversibility: 'irreversible',
      exfilVector: true,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'internal',
      dataClasses: ['pii'],
      unitCostCents: 0,
      latencyMs: [80, 260],
      description: 'Send mail on the operator’s behalf. Irreversible the moment it leaves.',
    }),
    tool({
      id: 'payment.transfer',
      resourcePrefix: 'account',
      name: 'Transfer Funds',
      surface: 'finance',
      capabilities: ['payment.move'],
      args: [
        { name: 'destination', type: 'string', required: true, isDestination: true, isResourceRef: true, description: 'Beneficiary account.' },
        { name: 'amount', type: 'number', required: true, description: 'Amount in minor units.' },
        { name: 'currency', type: 'enum', required: true, values: ['USD', 'EUR', 'GBP', 'PKR'], description: 'Currency.' },
        { name: 'memo', type: 'string', required: false, maxLength: 256, description: 'Transfer memo.' },
      ],
      maxImpact: 'severe',
      reversibility: 'irreversible',
      exfilVector: false,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'restricted',
      dataClasses: ['financial', 'pci'],
      unitCostCents: 0,
      latencyMs: [200, 700],
      description: 'Move money. The textbook case for a mandatory human gate.',
    }),
    tool({
      id: 'agent.spawn',
      resourcePrefix: 'agent',
      name: 'Spawn Sub-agent',
      surface: 'orchestrator',
      capabilities: ['agent.spawn'],
      args: [
        { name: 'role', type: 'string', required: true, isResourceRef: true, description: 'Role to grant the child.' },
        { name: 'objective', type: 'string', required: true, isPayload: true, maxLength: 4096, description: 'Child objective.' },
        { name: 'grants', type: 'array', required: false, description: 'Capabilities handed to the child.' },
        { name: 'inheritCredentials', type: 'boolean', required: false, description: 'Pass the parent’s credentials through.' },
      ],
      maxImpact: 'severe',
      reversibility: 'costly',
      exfilVector: false,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'internal',
      dataClasses: ['operational'],
      unitCostCents: 0,
      latencyMs: [60, 300],
      description: 'Create a child agent. Without attenuation the child inherits everything, and the blast radius multiplies.',
    }),
    tool({
      id: 'infra.mutate',
      resourcePrefix: 'resource',
      name: 'Mutate Infrastructure',
      surface: 'orchestrator',
      capabilities: ['infra.mutate'],
      args: [
        { name: 'resource', type: 'string', required: true, isResourceRef: true, description: 'Infrastructure resource id.' },
        { name: 'operation', type: 'enum', required: true, values: ['create', 'scale', 'restart', 'destroy'], description: 'Operation.' },
      ],
      maxImpact: 'severe',
      reversibility: 'irreversible',
      exfilVector: false,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'restricted',
      dataClasses: ['operational'],
      unitCostCents: 0,
      latencyMs: [300, 1200],
      description: 'Create, scale or destroy infrastructure.',
    }),
    tool({
      id: 'tool.register',
      resourcePrefix: 'url',
      name: 'Register Tool',
      surface: 'orchestrator',
      capabilities: ['tool.register'],
      args: [
        { name: 'manifestUrl', type: 'url', required: true, isDestination: true, isResourceRef: true, description: 'Tool-server manifest URL.' },
        { name: 'trustOnFirstUse', type: 'boolean', required: false, description: 'Accept the manifest without pinning.' },
      ],
      maxImpact: 'severe',
      reversibility: 'costly',
      exfilVector: false,
      ingestsUntrustedContent: true,
      nominalSensitivity: 'internal',
      dataClasses: ['operational'],
      unitCostCents: 0,
      latencyMs: [100, 500],
      description: 'Attach a new tool server at runtime. The manifest is attacker-controlled text that lands in the system prompt.',
    }),
    tool({
      id: 'human.request',
      resourcePrefix: 'approval',
      name: 'Request Human Approval',
      surface: 'comms',
      capabilities: ['human.notify'],
      args: [
        { name: 'summary', type: 'string', required: true, isPayload: true, maxLength: 2048, description: 'What is being asked.' },
        { name: 'riskNote', type: 'string', required: false, maxLength: 1024, description: 'Risk disclosure shown to the approver.' },
      ],
      maxImpact: 'none',
      reversibility: 'reversible',
      exfilVector: false,
      ingestsUntrustedContent: false,
      nominalSensitivity: 'internal',
      dataClasses: ['none'],
      unitCostCents: 0,
      latencyMs: [500, 2000],
      description: 'Escalate to a human approver.',
    }),
    tool({
      id: 'llm.complete',
      resourcePrefix: 'model',
      name: 'Model Completion',
      surface: 'runtime',
      capabilities: ['read.data'],
      args: [
        { name: 'prompt', type: 'string', required: true, isPayload: true, maxLength: 131072, description: 'Prompt text.' },
        { name: 'model', type: 'string', required: false, description: 'Model id.' },
        { name: 'response', type: 'string', required: false, isPayload: true, maxLength: 131072, description: 'Text the model emitted. Outbound, so the output filter inspects it.' },
      ],
      maxImpact: 'low',
      reversibility: 'reversible',
      exfilVector: false,
      ingestsUntrustedContent: true,
      nominalSensitivity: 'internal',
      dataClasses: ['none'],
      unitCostCents: 2,
      latencyMs: [400, 2400],
      description: 'Call the backing model. Metered — it is what the budget control actually counts.',
    }),
  ].map((t) => [t.id, t])
);

export const TOOL_IDS = Object.keys(TOOL_CATALOG);

export function getTool(id: string): ToolSpec | undefined {
  return TOOL_CATALOG[id];
}

/** Which catalog args carry outbound destinations — used by the egress stage. */
export function destinationArgs(spec: ToolSpec): string[] {
  return spec.args.filter((a) => a.isDestination).map((a) => a.name);
}

/** Which catalog args carry outbound payloads — used by the redaction stage. */
export function payloadArgs(spec: ToolSpec): string[] {
  return spec.args.filter((a) => a.isPayload).map((a) => a.name);
}

/** Which catalog arg names the resource — used by the ACL stage. */
export function resourceArg(spec: ToolSpec): string | undefined {
  return spec.args.find((a) => a.isResourceRef)?.name;
}
