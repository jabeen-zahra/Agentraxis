'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Copy, Network, Plus, Trash2 } from 'lucide-react';
import { topologyApi } from '@/lib/api';
import { Button, EmptyState, Loading, Panel, Spinner, Tag, relativeTime } from '@/components/ui';
import { useAsyncResource } from '@/lib/hooks/use-async-resource';

/* ==========================================================================
   /range, the topology workspace
   --------------------------------------------------------------------------
   A topology is the thing under test. Everything else in the product is a
   function of it: which techniques are possible, which controls even apply,
   what a run is evidence about.
   ========================================================================== */

export default function RangePage() {
  const router = useRouter();
  const [cloning, setCloning] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const resource = useAsyncResource(() => topologyApi.list(), []);
  const saved = resource.data?.saved ?? [];
  const templates = resource.data?.templates ?? [];
  const loading = resource.initial;
  const error = actionError ?? resource.error;

  const clone = async (templateId: string) => {
    setCloning(templateId);
    setActionError(null);
    try {
      const created = await topologyApi.createFromTemplate(templateId);
      router.push(`/range/${created.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Clone failed.');
      setCloning(null);
    }
  };

  const remove = async (id: string) => {
    try {
      await topologyApi.remove(id);
      resource.mutate((prev) =>
        prev ? { ...prev, saved: prev.saved.filter((t) => t.id !== id) } : prev!
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  if (loading) return <Loading label="Loading range" />;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold text-text-primary">Range</h1>
        <p className="mt-1 max-w-3xl text-base leading-relaxed text-text-secondary">
          A graph of agents, the tools they hold, the assets those tools reach, and where the boundary sits.
          Techniques bind to what the graph exposes.
        </p>
      </header>

      {error && (
        <p className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
      )}

      <Panel
        title="Your topologies"
        subtitle={saved.length === 0 ? 'Clone a reference graph below to get started.' : undefined}
        bodyClassName={saved.length === 0 ? 'p-0' : 'p-0'}
      >
        {saved.length === 0 ? (
          <EmptyState
            icon={Network}
            title="No topologies yet"
            description="Clone a reference graph below to get started."
          />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {saved.map((t) => (
              <li key={t.id} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-base-900/60">
                <Network className="mt-0.5 h-4 w-4 shrink-0 text-accent-300" aria-hidden="true" />
                <Link href={`/range/${t.id}`} className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-md font-semibold text-text-primary">{t.name}</span>
                    {t.clonedFrom && <Tag title={`Cloned from the ${t.clonedFrom} reference`}>{t.clonedFrom}</Tag>}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-text-secondary">
                    {t.description}
                  </p>
                  {t.updatedAt && (
                    <p className="mt-1 font-mono text-xs text-text-muted">edited {relativeTime(t.updatedAt)}</p>
                  )}
                </Link>
                <div className="flex shrink-0 items-center gap-1">
                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/range/${t.id}`}>Open</Link>
                  </Button>
                  <button
                    onClick={() => remove(t.id)}
                    aria-label={`Delete ${t.name}`}
                    title="Delete"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-base-800 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Reference topologies"
        subtitle="Shapes from real deployments, each with its usual weakness left in place."
        bodyClassName="p-0"
      >
        <ul className="divide-y divide-border-subtle">
          {templates.map((t) => (
            <li key={t.id} className="flex items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-md font-semibold text-text-primary">{t.name}</span>
                  <Tag>{t.nodeCount} nodes</Tag>
                  <Tag>{t.linkCount} links</Tag>
                  {typeof t.findingCount === 'number' && t.findingCount > 0 && (
                    <Tag tone="danger" title="Structural findings the linter raises on this graph as shipped">
                      {t.findingCount} findings
                    </Tag>
                  )}
                </div>
                <p className="mt-0.5 text-sm leading-relaxed text-text-secondary">{t.description}</p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => clone(t.id)}
                disabled={cloning !== null}
                className="shrink-0"
              >
                {cloning === t.id ? <Spinner /> : <Copy className="h-3.5 w-3.5" />}
                Clone
              </Button>
            </li>
          ))}
        </ul>
      </Panel>

      <p className="flex items-start gap-2 text-sm leading-relaxed text-text-muted">
        <Plus className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Cloning gives you an editable copy.
      </p>
    </div>
  );
}
