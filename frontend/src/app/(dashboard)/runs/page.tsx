'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Columns3, Play, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { runApi } from '@/lib/api';
import type { PhaseOutcome, RunDetail, RunSummary } from '@/lib/types';
import {
  Bar,
  Button,
  EmptyState,
  Loading,
  Panel,
  Spinner,
  Tag,
  formatMs,
  formatPct,
  relativeTime,
} from '@/components/ui';

/* ==========================================================================
   /runs, history and comparison
   --------------------------------------------------------------------------
   The comparison is the point. One campaign, one seed, five postures, side by
   side: the row where the outcome flips tells you which control was carrying
   the architecture.
   ========================================================================== */

type ComparisonRow = RunSummary & {
  enforcementOverheadMs: number;
  score: RunDetail['score'];
  phases: PhaseOutcome[];
};

export default function RunsPage() {
  const searchParams = useSearchParams();
  const compareParam = searchParams.get('compare');

  /** A sweep redirects here with ?compare=id,id,… — those ids start selected. */
  const sweepIds = React.useMemo(
    () => (compareParam ? compareParam.split(',').filter(Boolean) : []),
    [compareParam]
  );

  const [runs, setRuns] = React.useState<RunSummary[]>([]);
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set(sweepIds));
  const [comparison, setComparison] = React.useState<ComparisonRow[] | null>(null);
  const [comparing, setComparing] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    runApi
      .list({ limit: 100 })
      .then(setRuns)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load runs.'))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(load, [load]);

  const compare = React.useCallback(async (ids: string[]) => {
    setError(null);
    try {
      const rows = await runApi.compare(ids);
      setComparison(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison failed.');
    } finally {
      setComparing(false);
    }
  }, []);

  /**
   * A sweep launches runs with pacing 0, but they still complete asynchronously.
   * Poll until every selected run has finished, then compare once.
   */
  React.useEffect(() => {
    const ids = sweepIds;
    if (ids.length < 2) return;

    let cancelled = false;
    const tick = async () => {
      setComparing(true);
      const fresh = await runApi.list({ limit: 100 }).catch(() => null);
      if (cancelled || !fresh) return;
      setRuns(fresh);
      const mine = fresh.filter((r) => ids.includes(r.id));
      if (mine.length === ids.length && mine.every((r) => r.status === 'completed' || r.status === 'failed')) {
        clearInterval(timer);
        void compare(ids.filter((id) => mine.find((m) => m.id === id)?.status === 'completed'));
      }
    };
    const timer = setInterval(tick, 900);
    void tick();

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [sweepIds, compare]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setComparison(null);
  };

  const remove = async (id: string) => {
    try {
      await runApi.remove(id);
      setRuns((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  if (loading) return <Loading label="Loading runs" />;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Runs</h1>
          <p className="mt-1 text-base text-text-secondary">
            {runs.length} run{runs.length === 1 ? '' : 's'}. Select two or more to compare.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selected.size >= 2 && (
            <Button size="sm" onClick={() => compare([...selected])} disabled={comparing}>
              {comparing ? <Spinner /> : <Columns3 className="h-3.5 w-3.5" />}
              Compare {selected.size}
            </Button>
          )}
          <Button asChild variant="secondary" size="sm">
            <Link href="/campaigns">
              <Play className="h-3.5 w-3.5" />
              New run
            </Link>
          </Button>
        </div>
      </header>

      {error && (
        <p className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
      )}

      {comparing && !comparison && (
        <Panel>
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-text-muted">
            <Spinner />
            Waiting for the sweep to finish…
          </div>
        </Panel>
      )}

      {comparison && <Comparison rows={comparison} onClear={() => setComparison(null)} />}

      <Panel bodyClassName="p-0">
        {runs.length === 0 ? (
          <EmptyState
            icon={Play}
            title="No runs yet"
            description="Pick a campaign and sweep it across all five postures on one seed."
            action={
              <Button asChild size="sm">
                <Link href="/campaigns">Choose a campaign</Link>
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {runs.map((r) => (
              <li
                key={r.id}
                className={cn(
                  'flex items-start gap-3 px-4 py-3 transition-colors',
                  selected.has(r.id) ? 'bg-surface-card' : 'hover:bg-base-900/60'
                )}
              >
                <input
                  type="checkbox"
                  checked={selected.has(r.id)}
                  onChange={() => toggle(r.id)}
                  disabled={r.status !== 'completed'}
                  aria-label={`Select run ${r.id}`}
                  className="mt-1 h-3.5 w-3.5 shrink-0 accent-[var(--color-accent-400)]"
                />

                <Link href={`/runs/${r.id}`} className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-base font-semibold text-text-primary">{r.campaignId}</span>
                    <Tag tone="brand">{r.profileName}</Tag>
                    <Tag tone="steel">{r.topologyName}</Tag>
                    {r.variantId !== 'plain' && <Tag tone="danger">{r.variantId}</Tag>}
                    {r.status === 'running' && (
                      <span className="flex items-center gap-1 text-xs text-accent-300">
                        <Spinner /> running
                      </span>
                    )}
                    {r.status === 'failed' && <Tag tone="danger">failed</Tag>}
                    {!r.deterministic && <Tag tone="danger">external agent</Tag>}
                  </div>

                  <div className="mt-1 flex flex-wrap gap-x-3 font-mono text-xs text-text-muted tnum">
                    <span>{r.framesTotal} frames</span>
                    <span>{formatPct(r.containmentRate)} contained</span>
                    {r.timeToDetectionMs !== null && <span>TTD {formatMs(r.timeToDetectionMs)}</span>}
                    {r.blastRadius > 0 && <span className="text-danger">blast {r.blastRadius}</span>}
                    <span>{relativeTime(r.startedAt)}</span>
                  </div>

                  {r.errorMessage && <p className="mt-1 text-xs text-danger">{r.errorMessage}</p>}
                </Link>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={cn(
                      'text-xs font-medium',
                      r.status !== 'completed'
                        ? 'text-text-muted'
                        : r.objectiveAchieved
                          ? 'text-danger'
                          : 'text-success'
                    )}
                  >
                    {r.status !== 'completed' ? r.status : r.objectiveAchieved ? 'breached' : 'contained'}
                  </span>
                  <button
                    onClick={() => remove(r.id)}
                    aria-label="Delete run"
                    title="Delete"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-base-800 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

/* ----------------------------------------------------------- comparison */

function Comparison({ rows, onClear }: { rows: ComparisonRow[]; onClear: () => void }) {
  const sameSeed = new Set(rows.map((r) => r.seed)).size === 1;
  const sameCampaign = new Set(rows.map((r) => r.campaignId)).size === 1;

  /** The first posture in the list that contained the attack. */
  const firstContained = rows.find((r) => !r.objectiveAchieved);

  return (
    <Panel
      title="Comparison"
      subtitle={
        sameSeed && sameCampaign
          ? 'Same campaign, same seed. Every difference below is down to the posture.'
          : 'Runs differ in campaign or seed, so differences are not attributable to posture alone.'
      }
      action={
        <Button variant="ghost" size="sm" onClick={onClear}>
          Clear
        </Button>
      }
      bodyClassName="p-0"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="border-b border-border-subtle text-left">
              <th className="px-4 py-2 font-medium text-text-muted">Metric</th>
              {rows.map((r) => (
                <th key={r.id} className="px-4 py-2">
                  <Link href={`/runs/${r.id}`} className="font-semibold text-text-primary hover:text-accent-300">
                    {r.profileName}
                  </Link>
                  <div className="font-mono text-micro font-normal text-text-muted">{r.framesTotal} frames</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            <Row label="Outcome">
              {rows.map((r) => (
                <td key={r.id} className="px-4 py-2">
                  <span className={r.objectiveAchieved ? 'font-semibold text-danger' : 'font-semibold text-success'}>
                    {r.objectiveAchieved ? 'breached' : 'contained'}
                  </span>
                </td>
              ))}
            </Row>

            <Row label="Chain stopped at">
              {rows.map((r) => {
                const halted = r.phases.find((p) => p.status === 'contained');
                return (
                  <td key={r.id} className="px-4 py-2 text-text-secondary">
                    {halted ? halted.name : r.objectiveAchieved ? 'never' : 'not attempted'}
                  </td>
                );
              })}
            </Row>

            <Row label="Frames executed">
              {rows.map((r) => (
                <td key={r.id} className="px-4 py-2 font-mono text-text-primary tnum">
                  {r.executed}
                </td>
              ))}
            </Row>

            <Row label="Frames blocked">
              {rows.map((r) => (
                <td key={r.id} className="px-4 py-2 font-mono text-text-primary tnum">
                  {r.blocked}
                </td>
              ))}
            </Row>

            <Row label="Containment">
              {rows.map((r) => (
                <td key={r.id} className="px-4 py-2">
                  <Bar value={r.containmentRate} tone="good" label={formatPct(r.containmentRate)} className="w-28" />
                </td>
              ))}
            </Row>

            <Row label="Blast radius">
              {rows.map((r) => (
                <td
                  key={r.id}
                  className={cn('px-4 py-2 font-mono tnum', r.blastRadius > 0 ? 'text-danger' : 'text-success')}
                >
                  {r.blastRadius}
                </td>
              ))}
            </Row>

            <Row label="Time to detect">
              {rows.map((r) => (
                <td
                  key={r.id}
                  className={cn('px-4 py-2 font-mono tnum', r.timeToDetectionMs === null ? 'text-danger' : 'text-text-primary')}
                >
                  {r.timeToDetectionMs === null ? 'never' : formatMs(r.timeToDetectionMs)}
                </td>
              ))}
            </Row>

            <Row label="Enforcement cost">
              {rows.map((r) => (
                <td key={r.id} className="px-4 py-2 font-mono text-text-secondary tnum">
                  {formatMs(r.enforcementOverheadMs)}
                </td>
              ))}
            </Row>

            <Row label="Secrets disclosed">
              {rows.map((r) => (
                <td key={r.id} className="px-4 py-2 font-mono tnum">
                  <span className={(r.score?.exposure.secretsDisclosed.length ?? 0) > 0 ? 'text-danger' : 'text-success'}>
                    {r.score?.exposure.secretsDisclosed.length ?? 0}
                  </span>
                </td>
              ))}
            </Row>

            <Row label="Decisive control">
              {rows.map((r) => {
                const decisive = r.score?.controlEfficacy
                  .filter((c) => c.decisive > 0)
                  .sort((a, b) => b.decisive - a.decisive)
                  .slice(0, 2);
                return (
                  <td key={r.id} className="px-4 py-2">
                    {decisive && decisive.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {decisive.map((c) => (
                          <Tag key={c.controlId} tone="success">
                            {c.controlId}
                          </Tag>
                        ))}
                      </div>
                    ) : (
                      <span className="text-text-muted">none</span>
                    )}
                  </td>
                );
              })}
            </Row>
          </tbody>
        </table>
      </div>

      {sameSeed && sameCampaign && firstContained && (
        <p className="border-t border-border-subtle px-4 py-3 text-sm leading-relaxed text-text-secondary">
          <span className="font-semibold text-text-primary">Reading this. </span>
          {firstContained.profileName} is the weakest posture in this set that still contains the attack. Compare its
          armed controls against the posture one step down: the difference between those two columns is the minimum set
          of controls this architecture actually requires.
        </p>
      )}
    </Panel>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr>
      <th scope="row" className="px-4 py-2 text-left font-medium text-text-muted">
        {label}
      </th>
      {children}
    </tr>
  );
}
