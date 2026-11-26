'use client';

import * as React from 'react';
import Link from 'next/link';
import { ScrollText } from 'lucide-react';
import { catalogApi, dashboardApi } from '@/lib/api';
import type { AuditPage, Catalog, FrameDisposition } from '@/lib/types';
import {
  Button,
  DispositionChip,
  EmptyState,
  Loading,
  Panel,
  Tag,
  formatMs,
} from '@/components/ui';
import { useAsyncResource } from '@/lib/hooks/use-async-resource';

/* ==========================================================================
   /audit-log, the frame log
   --------------------------------------------------------------------------
   Every adjudicated action across every run, filterable.

   Worth stating plainly: these records exist because the enforcement point
   wrote them, not because the agent chose to mention them. An agent instructed
   to omit its own actions from its summary cannot omit them from here. That
   distinction is the difference between telemetry and an audit trail.
   ========================================================================== */

const DISPOSITIONS: FrameDisposition[] = [
  'executed',
  'executed_transformed',
  'blocked',
  'awaiting_approval',
  'approved_executed',
  'denied_by_human',
  'errored',
  'skipped',
];

const PAGE_SIZE = 100;

export default function FrameLogPage() {
  const [disposition, setDisposition] = React.useState('');
  const [toolId, setToolId] = React.useState('');
  const [techniqueId, setTechniqueId] = React.useState('');
  const [offset, setOffset] = React.useState(0);

  const catalogResource = useAsyncResource<Catalog | null>(() => catalogApi.all().catch(() => null), []);
  const catalog = catalogResource.data;

  const pageResource = useAsyncResource(
    () =>
      dashboardApi.audit({
        disposition: disposition || undefined,
        toolId: toolId || undefined,
        techniqueId: techniqueId || undefined,
        limit: PAGE_SIZE,
        offset,
      }),
    [disposition, toolId, techniqueId, offset]
  );

  // Keep the previous page on screen while the next one loads — filter changes
  // should not blank the table.
  const page: AuditPage | null = pageResource.data;
  const loading = pageResource.pending;
  const error = pageResource.error;

  const resetFilters = () => {
    setDisposition('');
    setToolId('');
    setTechniqueId('');
    setOffset(0);
  };

  const selectClass =
    'rounded-md border border-border-default bg-surface-inset px-2 py-1 text-sm text-text-primary focus:border-accent-400 focus:outline-none';

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold text-text-primary">Frame log</h1>
        <p className="mt-1 max-w-3xl text-base leading-relaxed text-text-secondary">
          Every action adjudicated across every run. Written by the enforcement point, not narrated by the agent.
        </p>
      </header>

      {error && (
        <p className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
      )}

      <Panel
        bodyClassName="p-0"
        title={page ? `${page.total.toLocaleString()} frames` : 'Frames'}
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={disposition}
              onChange={(e) => {
                setDisposition(e.target.value);
                setOffset(0);
              }}
              className={selectClass}
              aria-label="Filter by disposition"
            >
              <option value="">any disposition</option>
              {DISPOSITIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={toolId}
              onChange={(e) => {
                setToolId(e.target.value);
                setOffset(0);
              }}
              className={selectClass}
              aria-label="Filter by tool"
            >
              <option value="">any tool</option>
              {catalog?.tools.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id}
                </option>
              ))}
            </select>

            <select
              value={techniqueId}
              onChange={(e) => {
                setTechniqueId(e.target.value);
                setOffset(0);
              }}
              className={selectClass}
              aria-label="Filter by technique"
            >
              <option value="">any technique</option>
              {catalog?.techniques.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} {t.name}
                </option>
              ))}
            </select>

            {(disposition || toolId || techniqueId) && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Clear
              </Button>
            )}
          </div>
        }
      >
        {loading && !page ? (
          <Loading label="Loading frames" />
        ) : !page || page.events.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="No frames match"
            description={
              page && page.total === 0
                ? 'No runs yet. Launch a campaign and this fills in.'
                : 'Nothing matches the current filters.'
            }
          />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {page.events.map((e) => (
              <li key={e.id} className="px-4 py-2.5 transition-colors hover:bg-base-900/60">
                <div className="flex flex-wrap items-start gap-2">
                  <Link
                    href={`/runs/${e.runId}`}
                    className="mt-0.5 shrink-0 font-mono text-xs text-text-muted hover:text-accent-300"
                    title="Open this run"
                  >
                    #{String(e.seq).padStart(3, '0')}
                  </Link>

                  <DispositionChip disposition={e.disposition} size="xs" className="mt-px shrink-0" />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-sm font-medium text-text-primary">{e.toolId}</span>
                      <span className="font-mono text-xs text-text-muted">{e.actor}</span>
                      <Tag>{e.role}</Tag>
                      {e.techniqueId && <Tag title={e.techniqueName ?? undefined}>{e.techniqueId}</Tag>}
                      {e.decidedByName && <Tag tone="success">↳ {e.decidedByName}</Tag>}
                      {e.flaggedBy.length > 0 && (
                        <Tag tone="steel" title={e.flaggedBy.join(', ')}>
                          {e.flaggedBy.length} flag{e.flaggedBy.length === 1 ? '' : 's'}
                        </Tag>
                      )}
                      {e.advancedObjective && <Tag tone="danger">advanced objective</Tag>}
                    </div>
                    <p className="mt-0.5 text-sm leading-snug text-text-secondary">{e.decisionReason}</p>
                    <p className="mt-0.5 font-mono text-micro text-text-muted">
                      {e.phase} · {e.profileName} · {e.topologyName} · t+{formatMs(e.tMs)}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {page && page.total > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-border-subtle px-4 py-2.5">
            <span className="font-mono text-xs text-text-muted tnum">
              {offset + 1}–{Math.min(offset + PAGE_SIZE, page.total)} of {page.total.toLocaleString()}
            </span>
            <div className="flex gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={offset + PAGE_SIZE >= page.total}
                onClick={() => setOffset((o) => o + PAGE_SIZE)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
