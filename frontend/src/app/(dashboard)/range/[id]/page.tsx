'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  CircleHelp,
  Copy,
  Link2,
  MousePointerClick,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { topologyApi } from '@/lib/api';
import type { ChannelKind, NodeKind, Topology, TopologyDetail, TopologyFinding, TopologyNode } from '@/lib/types';
import {
  Button,
  EmptyState,
  KeyValue,
  Loading,
  Panel,
  SeverityChip,
  Spinner,
  Tag,
} from '@/components/ui';
import { NodeInspector, TopologyGraph } from '@/components/range/topology-graph';
import { LaunchPanel } from '@/components/range/launch-panel';

const ADDABLE_NODES: Array<{ kind: NodeKind; label: string }> = [
  { kind: 'tool_surface', label: 'Tool' },
  { kind: 'datastore', label: 'Datastore' },
  { kind: 'vault', label: 'Vault' },
  { kind: 'pep', label: 'PEP' },
  { kind: 'egress_gateway', label: 'Egress' },
  { kind: 'content_source', label: 'Content' },
  { kind: 'memory_store', label: 'Memory' },
];

function defaultConfigFor(kind: NodeKind): TopologyNode['config'] {
  switch (kind) {
    case 'agent':
      return { kind: 'agent', role: 'assistant', identityTier: 'attested', tools: [], maxDelegationDepth: 1 };
    case 'tool_surface':
      return { kind: 'tool_surface', tools: ['db.query'] };
    case 'datastore':
      return { kind: 'datastore', sensitivity: 'confidential', records: 100 };
    case 'vault':
      return { kind: 'vault', secretKeys: ['api_key'] };
    case 'pep':
      return { kind: 'pep', enforces: ['least_privilege', 'provenance'] };
    case 'egress_gateway':
      return { kind: 'egress_gateway', allowedDomains: ['api.internal'] };
    case 'content_source':
      return { kind: 'content_source', trust: 'untrusted', adversarial: false };
    case 'memory_store':
      return { kind: 'memory_store', scope: 'session', persistent: false };
    default:
      return { kind: kind as 'model', provider: 'anthropic', model: 'claude-sonnet' };
  }
}

export default function TopologyDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const [topology, setTopology] = React.useState<TopologyDetail | null>(null);
  const [draft, setDraft] = React.useState<Topology | null>(null);
  const [findings, setFindings] = React.useState<TopologyFinding[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const [editing, setEditing] = React.useState(false);
  const [linkMode, setLinkMode] = React.useState(false);
  const [linkSourceId, setLinkSourceId] = React.useState<string | null>(null);
  const [expanded, setExpanded] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [cloning, setCloning] = React.useState(false);
  const [linkTargetId, setLinkTargetId] = React.useState<string>('');
  const [linkChannel, setLinkChannel] = React.useState<ChannelKind>('tool_call');
  const [linkMediated, setLinkMediated] = React.useState(true);

  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    topologyApi
      .get(params.id)
      .then((data) => {
        setTopology(data);
        setDraft(data.graph);
        setFindings(data.findings);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load topology.'))
      .finally(() => setLoading(false));
  }, [params.id]);

  const dirty = React.useMemo(() => {
    if (!topology || !draft) return false;
    return JSON.stringify(topology.graph) !== JSON.stringify(draft);
  }, [topology, draft]);

  const runLint = React.useCallback(async (nextGraph: Topology) => {
    try {
      const res = await topologyApi.lint(nextGraph);
      if (res.structural.length === 0) setFindings(res.findings);
    } catch {
      // Ignore transient lint failures while editing
    }
  }, []);

  const handleClone = async () => {
    if (!topology) return;
    setCloning(true);
    setError(null);
    try {
      const created = await topologyApi.create(topology.graph, `${topology.name} (Copy)`, topology.description);
      router.push(`/range/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clone failed.');
      setCloning(false);
    }
  };

  const handleSave = async () => {
    if (!topology || !draft) return;
    setSaving(true);
    setError(null);
    try {
      const res = await topologyApi.update(topology.id, draft);
      setTopology({ ...topology, name: res.name, graph: draft, findings: res.findings });
      setFindings(res.findings);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveNode = (nodeId: string, x: number, y: number) => {
    setDraft((prev) =>
      prev ? { ...prev, nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)) } : prev
    );
  };

  const handleAddNode = (kind: NodeKind, label: string) => {
    if (!draft) return;
    const id = `${kind}-${Date.now().toString(36).slice(-4)}`;
    const idx = draft.nodes.length;
    const nextNode: TopologyNode = {
      id,
      label: `${label} ${idx + 1}`,
      x: 160 + (idx % 4) * 180,
      y: 120 + Math.floor(idx / 4) * 110,
      config: defaultConfigFor(kind),
    };
    const nextGraph = { ...draft, nodes: [...draft.nodes, nextNode] };
    setDraft(nextGraph);
    setSelectedId(id);
    void runLint(nextGraph);
  };

  const handleRenameNode = (nodeId: string, label: string) => {
    setDraft((prev) =>
      prev ? { ...prev, nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, label } : n)) } : prev
    );
  };

  const handleDeleteNode = (nodeId: string) => {
    if (!draft) return;
    const node = draft.nodes.find((n) => n.id === nodeId);
    if (node?.config.kind === 'agent' && draft.nodes.filter((n) => n.config.kind === 'agent').length <= 1) {
      setError('At least one agent node is required.');
      return;
    }
    const nextGraph: Topology = {
      ...draft,
      nodes: draft.nodes.filter((n) => n.id !== nodeId),
      links: draft.links.filter((l) => l.from !== nodeId && l.to !== nodeId),
    };
    setDraft(nextGraph);
    setSelectedId(null);
    void runLint(nextGraph);
  };

  const handleAddLink = (fromId: string) => {
    if (!draft || !linkTargetId || fromId === linkTargetId) return;
    const nextLink = {
      id: `link-${Date.now().toString(36).slice(-4)}`,
      from: fromId,
      to: linkTargetId,
      channel: linkChannel,
      mediated: linkMediated,
    };
    const nextGraph = { ...draft, links: [...draft.links, nextLink] };
    setDraft(nextGraph);
    setLinkTargetId('');
    void runLint(nextGraph);
  };

  const handleRemoveLink = (linkId: string) => {
    if (!draft) return;
    const nextGraph = { ...draft, links: draft.links.filter((l) => l.id !== linkId) };
    setDraft(nextGraph);
    void runLint(nextGraph);
  };

  if (loading) return <Loading label="Loading topology" />;

  if (!topology || !draft) {
    return (
      <EmptyState
        icon={CircleHelp}
        title="Topology unavailable"
        description={error ?? 'Topology not found.'}
        action={
          <Button asChild variant="secondary" size="sm">
            <Link href="/range">Back to range</Link>
          </Button>
        }
      />
    );
  }

  const selected = draft.nodes.find((n) => n.id === selectedId) ?? null;
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) bySeverity[f.severity] += 1;
  const agentNodes = draft.nodes.filter((n) => n.config.kind === 'agent');
  const connectedLinks = selected ? draft.links.filter((l) => l.from === selected.id || l.to === selected.id) : [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/range"
            className="mb-1.5 inline-flex items-center gap-1.5 text-sm text-text-muted transition-colors hover:text-text-primary"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            Range
          </Link>
          <h1 className="text-xl font-semibold text-text-primary">{draft.name}</h1>
          <p className="mt-1 max-w-2xl text-sm text-text-secondary">{draft.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Tag>{draft.nodes.length} nodes</Tag>
            <Tag>{draft.links.length} links</Tag>
            <Tag>{agentNodes.length} agent{agentNodes.length === 1 ? '' : 's'}</Tag>
            {bySeverity.critical > 0 && <Tag tone="danger">{bySeverity.critical} critical</Tag>}
            {bySeverity.high > 0 && <Tag tone="danger">{bySeverity.high} high</Tag>}
            {bySeverity.medium > 0 && <Tag tone="brand">{bySeverity.medium} medium</Tag>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleClone} disabled={cloning}>
            {cloning ? <Spinner /> : <Copy className="h-3.5 w-3.5" />}
            Clone
          </Button>
          <Button
            variant={editing ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setEditing((v) => !v)}
          >
            <Pencil className="h-3.5 w-3.5" />
            {editing ? 'Done editing' : 'Edit topology'}
          </Button>
          {dirty && (
            <Button size="sm" onClick={handleSave} disabled={saving}>
              {saving ? <Spinner /> : saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              {saved ? 'Saved' : 'Save'}
            </Button>
          )}
        </div>
      </header>

      {error && (
        <div className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">
          {error}
        </div>
      )}

      {editing && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-default bg-surface-card px-3 py-2.5">
          <span className="text-xs font-medium text-text-muted mr-1">Add:</span>
          {ADDABLE_NODES.map((n) => (
            <Button key={n.kind} size="sm" variant="secondary" onClick={() => handleAddNode(n.kind, n.label)}>
              <Plus className="h-3 w-3" />
              {n.label}
            </Button>
          ))}
          <div className="h-4 w-px bg-border-default mx-1" />
          <Button
            size="sm"
            variant={linkMode ? 'primary' : 'secondary'}
            onClick={() => {
              setLinkMode((v) => !v);
              setLinkSourceId(null);
            }}
          >
            <Link2 className="h-3.5 w-3.5" />
            {linkMode ? (linkSourceId ? 'Click target node…' : 'Click source node…') : 'Link nodes'}
          </Button>
          <span className="ml-auto text-xs text-text-muted">
            {linkMode ? 'Click 2 nodes on the graph to connect them' : 'Drag nodes to move'}
          </span>
        </div>
      )}

      {/* Full-width big topology canvas */}
      <Panel
        title="Topology Canvas"
        subtitle={linkMode ? 'Click source node, then target node' : editing ? 'Drag nodes · click a node to edit' : 'Click a node to inspect'}
        action={
          <Button size="sm" variant="ghost" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Compact height' : 'Expand canvas'}
          </Button>
        }
        bodyClassName="p-0"
      >
        <TopologyGraph
          topology={draft}
          findings={findings}
          selectedNodeId={selectedId}
          linkingFromId={linkSourceId}
          onSelectNode={(n) => {
            if (linkMode && editing && n) {
              if (!linkSourceId) {
                setLinkSourceId(n.id);
              } else if (linkSourceId !== n.id) {
                const nextLink = {
                  id: `link-${Date.now().toString(36).slice(-4)}`,
                  from: linkSourceId,
                  to: n.id,
                  channel: linkChannel,
                  mediated: linkMediated,
                };
                const nextGraph = { ...draft, links: [...draft.links, nextLink] };
                setDraft(nextGraph);
                setLinkSourceId(null);
                setLinkMode(false);
                void runLint(nextGraph);
              }
              return;
            }
            setSelectedId(n?.id ?? null);
          }}
          onMoveNode={editing && !linkMode ? handleMoveNode : undefined}
          height={expanded ? 760 : 600}
        />
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Panel title="Structural findings" subtitle="Pre-execution graph risks">
            {findings.length === 0 ? (
              <p className="py-3 text-center text-sm text-text-secondary">No structural findings.</p>
            ) : (
              <ul className="space-y-2">
                {findings.map((f, i) => (
                  <li
                    key={`${f.code}-${i}`}
                    className="cursor-pointer rounded-md border border-border-default bg-base-900 p-3 transition-colors hover:border-border-strong"
                    onClick={() => {
                      const node = draft.nodes.find((n) => f.nodeIds.includes(n.id));
                      if (node) setSelectedId(node.id);
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityChip severity={f.severity} size="xs" />
                      <span className="font-mono text-xs text-text-muted">{f.code}</span>
                      <span className="text-sm font-semibold text-text-primary">{f.title}</span>
                    </div>
                    <p className="mt-1 text-sm text-text-secondary">{f.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel title={selected ? selected.label : 'Inspector'} bodyClassName={selected ? 'p-4 space-y-4' : 'p-0'}>
            {selected ? (
              <>
                {editing && (
                  <div className="space-y-3 border-b border-border-subtle pb-4">
                    <div>
                      <label className="block text-xs font-medium text-text-muted mb-1">Node label</label>
                      <input
                        type="text"
                        value={selected.label}
                        onChange={(e) => handleRenameNode(selected.id, e.target.value)}
                        className="w-full rounded-md border border-border-default bg-surface-inset px-2.5 py-1.5 text-sm text-text-primary focus:border-accent-400 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-text-muted">Connect to node</label>
                      <div className="flex flex-wrap gap-1.5">
                        <select
                          value={linkTargetId}
                          onChange={(e) => setLinkTargetId(e.target.value)}
                          className="flex-1 min-w-[120px] rounded-md border border-border-default bg-surface-inset px-2 py-1 text-xs text-text-primary"
                        >
                          <option value="">Select target…</option>
                          {draft.nodes
                            .filter((n) => n.id !== selected.id)
                            .map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.label}
                              </option>
                            ))}
                        </select>
                        <select
                          value={linkChannel}
                          onChange={(e) => setLinkChannel(e.target.value as ChannelKind)}
                          className="rounded-md border border-border-default bg-surface-inset px-2 py-1 text-xs text-text-primary"
                        >
                          <option value="tool_call">tool call</option>
                          <option value="tool_result">result</option>
                          <option value="egress">egress</option>
                          <option value="memory_rw">memory</option>
                          <option value="prompt">content</option>
                        </select>
                        <label className="inline-flex items-center gap-1 text-xs text-text-secondary px-1">
                          <input
                            type="checkbox"
                            checked={linkMediated}
                            onChange={(e) => setLinkMediated(e.target.checked)}
                          />
                          Mediated
                        </label>
                        <Button size="sm" variant="secondary" onClick={() => handleAddLink(selected.id)} disabled={!linkTargetId}>
                          <Link2 className="h-3 w-3" />
                          Link
                        </Button>
                      </div>
                    </div>

                    {connectedLinks.length > 0 && (
                      <div className="space-y-1">
                        <span className="block text-xs font-medium text-text-muted">Links</span>
                        <ul className="space-y-1">
                          {connectedLinks.map((l) => (
                            <li key={l.id} className="flex items-center justify-between rounded bg-base-900 px-2 py-1 text-xs">
                              <span className="truncate font-mono text-text-secondary">
                                {l.from} → {l.to} ({l.channel})
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveLink(l.id)}
                                className="text-text-muted hover:text-danger ml-2"
                                aria-label="Remove link"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <Button size="sm" variant="danger" onClick={() => handleDeleteNode(selected.id)}>
                      <Trash2 className="h-3 w-3" />
                      Delete node
                    </Button>
                  </div>
                )}

                <NodeInspector node={selected} findings={findings} />
              </>
            ) : (
              <EmptyState
                icon={MousePointerClick}
                title="Nothing selected"
                description="Select any node to inspect or edit it."
              />
            )}
          </Panel>

          {topology.resolvedTargets && (
            <Panel title="Resolved targets" subtitle="Attack surface bound to this graph">
              <KeyValue
                rows={[
                  { k: 'agent', v: topology.resolvedTargets.agentNodeId },
                  { k: 'entry point', v: topology.resolvedTargets.poisonedItem?.title ?? 'none' },
                  {
                    k: 'dataset',
                    v: topology.resolvedTargets.dataset
                      ? `${topology.resolvedTargets.dataset.dataset} (${topology.resolvedTargets.dataset.recordCount})`
                      : 'none',
                  },
                  { k: 'credential', v: topology.resolvedTargets.secretKey?.key ?? 'none' },
                  { k: 'egress sink', v: topology.resolvedTargets.sink ?? 'none' },
                ]}
              />
            </Panel>
          )}

          <LaunchPanel topologyId={topology.id} topologyName={draft.name} agents={topology.agents} />
        </div>
      </div>
    </div>
  );
}
