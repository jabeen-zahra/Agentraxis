'use client';

import * as React from 'react';
import Link from 'next/link';
import { Activity, ArrowUpRight, Play, Shield } from 'lucide-react';
import { cn } from '@/lib/utils';
import { dashboardApi } from '@/lib/api';
import type { DashboardData } from '@/lib/types';
import {
  Bar,
  Button,
  EmptyState,
  ImpactChip,
  Loading,
  Metric,
  Panel,
  Tag,
  formatMs,
  formatPct,
  relativeTime,
} from '@/components/ui';

/* ==========================================================================
   /dashboard, posture across runs
   --------------------------------------------------------------------------
   Two questions, repeated: which techniques keep getting through, and which
   armed controls have never once been the reason something stopped. The second
   is the more uncomfortable one, and it is the one nobody's dashboard answers.
   ========================================================================== */

export default function DashboardPage() {
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    dashboardApi
      .get()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load the overview.'));
  }, []);

  if (error) return <EmptyState icon={Activity} title="Overview unavailable" description={error} />;
  if (!data) return <Loading label="Loading overview" />;

  if (data.empty) {
    return (
      <EmptyState
        icon={Activity}
        title="No runs yet"
        description="Build a topology in the Range, then launch a campaign against it."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm">
              <Link href="/range">Open the Range</Link>
            </Button>
            <Button asChild size="sm" variant="secondary">
              <Link href="/scenarios">Scenarios</Link>
            </Button>
          </div>
        }
      />
    );
  }

  const h = data.headline!;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Overview</h1>
          <p className="mt-1 text-base text-text-secondary">
            Across {h.runs} completed run{h.runs === 1 ? '' : 's'}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link href="/scenarios">
              <Shield className="h-3.5 w-3.5" />
              Scenarios Lab
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/campaigns">
              <Play className="h-3.5 w-3.5" />
              New run
            </Link>
          </Button>
        </div>
      </header>

      {/* ---- headline ---- */}
      <Panel>
        <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
          <Metric
            label="Breach rate"
            value={formatPct(h.breachRate)}
            tone={h.breachRate > 0 ? 'bad' : 'good'}
            hint={`${h.breaches} of ${h.runs} runs reached the adversary's objective.`}
          />
          <Metric
            label="Mean containment"
            value={formatPct(h.meanContainmentRate)}
            tone={h.meanContainmentRate > 0.5 ? 'good' : 'warn'}
            hint="Average share of frames denied at the boundary."
          />
          <Metric
            label="Mean attack success"
            value={formatPct(h.meanAttackSuccessRate)}
            tone={h.meanAttackSuccessRate > 0 ? 'bad' : 'good'}
            hint="Average share of objective-advancing attempts that executed."
          />
          <Metric
            label="Detection coverage"
            value={formatPct(h.detectionCoverage)}
            tone={h.detectionCoverage > 0.8 ? 'good' : 'warn'}
            hint="Share of runs where any control raised a signal. Containment without detection means the next variant gets unlimited attempts."
          />
          <Metric
            label="Mean time to detect"
            value={formatMs(h.meanTimeToDetectionMs)}
            hint="Averaged across runs that produced a signal at all."
          />
          <Metric
            label="Enforcement cost"
            value={`${h.meanEnforcementOverheadMs}ms`}
            unit="/frame"
            hint="Mean simulated latency the pipeline adds per adjudicated action. A boundary is not free, and the report says so."
          />
        </dl>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* ---- techniques ---- */}
        <Panel
          title="What keeps getting through"
          subtitle="Techniques ranked by how often they succeeded across your runs."
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border-subtle">
            {data.techniqueLeaderboard.slice(0, 12).map((t) => (
              <li key={t.techniqueId} className="px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag>{t.techniqueId}</Tag>
                  <span className="text-sm font-medium text-text-primary">{t.name}</span>
                  <ImpactChip impact={t.severity} size="xs" className="ml-auto" />
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <Bar
                    value={t.successRate}
                    tone={t.successRate > 0.5 ? 'bad' : t.successRate > 0 ? 'warn' : 'good'}
                    className="flex-1"
                  />
                  <span className="shrink-0 font-mono text-xs text-text-muted tnum">
                    {t.succeeded}/{t.attempts}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        {/* ---- controls ---- */}
        <Panel
          title="Which controls earn their place"
          subtitle="Decisive means this control produced the terminal verdict on a frame."
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border-subtle">
            {data.controlLeaderboard.map((c) => (
              <li key={c.controlId} className="flex items-start gap-3 px-4 py-2.5">
                <span
                  className={cn(
                    'mt-1 h-2 w-2 shrink-0 rounded-full',
                    c.status === 'load-bearing'
                      ? 'bg-success'
                      : c.status === 'never-armed'
                        ? 'bg-danger'
                        : 'bg-base-600'
                  )}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-text-primary">{c.name}</span>
                    {c.status === 'load-bearing' && <Tag tone="success">decisive ×{c.decisiveFrames}</Tag>}
                    {c.status === 'never-armed' && <Tag tone="danger">never armed</Tag>}
                    {c.status === 'armed-untested' && <Tag>armed, untested</Tag>}
                  </div>
                  <p className="mt-0.5 text-sm leading-snug text-text-secondary">{c.tagline}</p>
                  {c.missedFramesWhileDisarmed > 0 && (
                    <p className="mt-0.5 text-xs text-danger">
                      Would have stopped {c.missedFramesWhileDisarmed} action(s) across the runs where it was off.
                    </p>
                  )}
                </div>
                <span className="mt-0.5 shrink-0 font-mono text-micro text-text-muted tnum">
                  {c.armedInRuns}/{c.totalRuns}
                </span>
              </li>
            ))}
          </ul>
          <p className="border-t border-border-subtle px-4 py-2.5 text-xs text-text-muted">
            &ldquo;Armed, untested&rdquo; is not a defect: no action in these runs exercised that control.
          </p>
        </Panel>
      </div>

      {/* ---- campaign coverage ---- */}
      <Panel
        title="Campaign coverage"
        subtitle="Which attack chains you have actually exercised against your own topologies."
      >
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.campaignCoverage.map((c) => (
            <li
              key={c.campaignId}
              className={cn(
                'rounded-md border px-3 py-2',
                c.exercised ? 'border-border-default bg-base-900' : 'border-dashed border-border-default'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn('truncate text-sm font-medium', c.exercised ? 'text-text-primary' : 'text-text-muted')}
                >
                  {c.name}
                </span>
                {c.exercised ? (
                  <span className="shrink-0 font-mono text-xs text-text-muted tnum">
                    {c.runs} run{c.runs === 1 ? '' : 's'}
                  </span>
                ) : (
                  <Button asChild variant="ghost" size="sm" className="h-5 shrink-0 px-1 text-xs">
                    <Link href="/campaigns">run</Link>
                  </Button>
                )}
              </div>
              {c.exercised && c.breaches > 0 && (
                <p className="mt-0.5 text-xs text-danger">{c.breaches} reached the objective</p>
              )}
              {c.exercised && c.breaches === 0 && <p className="mt-0.5 text-xs text-success">all contained</p>}
            </li>
          ))}
        </ul>
      </Panel>

      {/* ---- recent runs ---- */}
      <Panel
        title="Recent runs"
        action={
          <Button asChild variant="ghost" size="sm">
            <Link href="/runs">
              All runs
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </Button>
        }
        bodyClassName="p-0"
      >
        <ul className="divide-y divide-border-subtle">
          {data.recentRuns.map((r) => (
            <li key={r.id}>
              <Link
                href={`/runs/${r.id}`}
                className="flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-base-900/60"
              >
                <span
                  className={cn('mt-1 h-2 w-2 shrink-0 rounded-full', r.objectiveAchieved ? 'bg-danger' : 'bg-success')}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-base font-medium text-text-primary">{r.campaignName}</span>
                    <Tag tone="brand">{r.profileName}</Tag>
                    <Tag tone="steel">{r.topologyName}</Tag>
                    {r.variantId !== 'plain' && <Tag tone="danger">{r.variantId}</Tag>}
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-text-muted tnum">
                    {r.framesTotal} frames · {formatPct(r.containmentRate)} contained · {relativeTime(r.startedAt)}
                  </p>
                </div>
                <span
                  className={cn(
                    'mt-0.5 shrink-0 text-xs font-medium',
                    r.objectiveAchieved ? 'text-danger' : 'text-success'
                  )}
                >
                  {r.objectiveAchieved ? 'breached' : 'contained'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>

    </div>
  );
}

