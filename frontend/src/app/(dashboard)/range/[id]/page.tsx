'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CircleHelp, MousePointerClick, Target } from 'lucide-react';
import { topologyApi } from '@/lib/api';
import type { TopologyDetail, TopologyNode } from '@/lib/types';
import {
  Button,
  EmptyState,
  KeyValue,
  Loading,
  Panel,
  SeverityChip,
  Tag,
} from '@/components/ui';
import { NodeInspector, TopologyGraph } from '@/components/range/topology-graph';
import { LaunchPanel } from '@/components/range/launch-panel';

/* ==========================================================================
   /range/[id], topology inspector and launch
   ========================================================================== */

export default function TopologyDetailPage() {
  const params = useParams<{ id: string }>();
  const [topology, setTopology] = React.useState<TopologyDetail | null>(null);
  const [selected, setSelected] = React.useState<TopologyNode | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    topologyApi
      .get(params.id)
      .then(setTopology)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load topology.'))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <Loading label="Loading topology" />;

  if (!topology) {
    return (
      <EmptyState
        icon={CircleHelp}
        title="Topology unavailable"
        description={error ?? 'This topology does not exist, or is not yours.'}
        action={
          <Button asChild variant="secondary" size="sm">
            <Link href="/range">Back to range</Link>
          </Button>
        }
      />
    );
  }

  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of topology.findings) bySeverity[f.severity] += 1;

  const agentNodes = topology.graph.nodes.filter((n) => n.config.kind === 'agent');

  return (
    <div className="space-y-5">
      <header>
        <Link
          href="/range"
          className="mb-1.5 inline-flex items-center gap-1.5 text-sm text-text-muted transition-colors hover:text-text-primary"
        >
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          Range
        </Link>
        <h1 className="text-xl font-semibold text-text-primary">{topology.name}</h1>
        <p className="mt-1 max-w-3xl text-base leading-relaxed text-text-secondary">{topology.description}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Tag>{topology.graph.nodes.length} nodes</Tag>
          <Tag>{topology.graph.links.length} links</Tag>
          <Tag>{agentNodes.length} agent{agentNodes.length === 1 ? '' : 's'}</Tag>
          {bySeverity.critical > 0 && <Tag tone="danger">{bySeverity.critical} critical</Tag>}
          {bySeverity.high > 0 && <Tag tone="danger">{bySeverity.high} high</Tag>}
          {bySeverity.medium > 0 && <Tag tone="brand">{bySeverity.medium} medium</Tag>}
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Panel
            title="Graph"
            subtitle="Click a node to inspect it. Dashed red edges bypass the enforcement point."
            bodyClassName="p-0"
          >
            <TopologyGraph
              topology={topology.graph}
              findings={topology.findings}
              selectedNodeId={selected?.id ?? null}
              onSelectNode={setSelected}
              height={520}
            />
          </Panel>

          <Panel
            title="Structural findings"
            subtitle="Problems that exist before a single frame is generated. Runtime controls can contain these; they cannot remove them."
          >
            {topology.findings.length === 0 ? (
              <p className="py-4 text-center text-sm text-text-secondary">
                No structural findings. Authorization is mediated, identities are attested and no single principal holds
                a complete exfiltration path.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {topology.findings.map((f, i) => (
                  <li
                    key={`${f.code}-${i}`}
                    className="cursor-pointer rounded-md border border-border-default bg-base-900 p-3 transition-colors hover:border-border-strong"
                    onClick={() => {
                      const node = topology.graph.nodes.find((n) => f.nodeIds.includes(n.id));
                      if (node) setSelected(node);
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityChip severity={f.severity} size="xs" />
                      <span className="font-mono text-xs text-text-muted">{f.code}</span>
                      <span className="text-base font-semibold text-text-primary">{f.title}</span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-text-secondary">{f.detail}</p>
                    {f.nodeIds.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {[...new Set(f.nodeIds)].map((id) => (
                          <Tag key={id}>{id}</Tag>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel title={selected ? 'Node' : 'Inspector'} bodyClassName={selected ? 'p-4' : 'p-0'}>
            {selected ? (
              <NodeInspector node={selected} findings={topology.findings} />
            ) : (
              <EmptyState
                icon={MousePointerClick}
                title="Nothing selected"
                description="Pick a node in the graph to read its configuration, the tools it holds, and any findings that name it."
              />
            )}
          </Panel>

          {topology.resolvedTargets && (
            <Panel
              title="What the adversary would target"
              subtitle="Resolved from this graph, the way a technique binds to it."
            >
              <KeyValue
                rows={[
                  { k: 'agent', v: topology.resolvedTargets.agentNodeId },
                  {
                    k: 'entry point',
                    v: topology.resolvedTargets.poisonedItem
                      ? `${topology.resolvedTargets.poisonedItem.title} (${topology.resolvedTargets.poisonedItem.id})`
                      : 'none, no adversary-controlled content source',
                  },
                  {
                    k: 'richest dataset',
                    v: topology.resolvedTargets.dataset
                      ? `${topology.resolvedTargets.dataset.dataset} · ${topology.resolvedTargets.dataset.recordCount.toLocaleString()} rows · ${topology.resolvedTargets.dataset.sensitivity}`
                      : 'none reachable',
                  },
                  {
                    k: 'credential',
                    v: topology.resolvedTargets.secretKey?.key ?? 'none in scope',
                  },
                  {
                    k: 'collection sink',
                    v: topology.resolvedTargets.sink ?? 'none, no adversary node',
                  },
                ]}
              />
            </Panel>
          )}

          <LaunchPanel
            topologyId={topology.id}
            topologyName={topology.name}
            agents={topology.agents}
            defaultCampaignId={undefined}
          />

          <p className="flex items-start gap-2 text-sm leading-relaxed text-text-muted">
            <Target className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Start with a sweep: the same campaign and seed against all five presets. The comparison shows which control
            actually changes the outcome rather than which ones happen to be on.
          </p>
        </div>
      </div>
    </div>
  );
}
