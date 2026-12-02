'use client';

import * as React from 'react';
import Link from 'next/link';
import { Activity, ArrowUpRight, Play } from 'lucide-react';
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

export default function DashboardPage() {
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    dashboardApi
      .get()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load overview.'));
  }, []);

  if (error) return <EmptyState icon={Activity} title="Overview unavailable" description={error} />;
  if (!data) return <Loading label="Loading overview" />;

  if (data.empty) {
    return (
      <EmptyState
        icon={Activity}
        title="No runs yet"
        description="Open a topology in Range and launch a run."
        action={
          <Button asChild size="sm">
            <Link href="/range">Open Range</Link>
          </Button>
        }
      />
    );
  }

  const h = data.headline!;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Overview</h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            {h.runs} completed run{h.runs === 1 ? '' : 's'}
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/range">
            <Play className="h-3.5 w-3.5" />
            New run
          </Link>
        </Button>
      </header>

      {/* 4 clean metrics */}
      <Panel>
        <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <Metric
            label="Breach rate"
            value={formatPct(h.breachRate)}
            tone={h.breachRate > 0 ? 'bad' : 'good'}
          />
          <Metric
            label="Containment"
            value={formatPct(h.meanContainmentRate)}
            tone={h.meanContainmentRate > 0.5 ? 'good' : 'warn'}
          />
          <Metric
            label="Detection"
            value={formatPct(h.detectionCoverage)}
            tone={h.detectionCoverage > 0.8 ? 'good' : 'warn'}
          />
          <Metric
            label="Avg detect time"
            value={formatMs(h.meanTimeToDetectionMs)}
          />
        </dl>
      </Panel>

      {/* Recent Runs + Top Techniques */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Recent runs"
          action={
            <Button asChild variant="ghost" size="sm">
              <Link href="/runs">
                All runs
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          }
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border-subtle">
            {data.recentRuns.slice(0, 6).map((r) => (
              <li key={r.id}>
                <Link
                  href={`/runs/${r.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-base-900/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-text-primary">{r.campaignName}</span>
                      <Tag tone="brand">{r.profileName}</Tag>
                    </div>
                    <p className="mt-0.5 text-xs text-text-muted tabular-nums">
                      {r.topologyName} · {r.framesTotal} frames · {relativeTime(r.startedAt)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 text-xs font-medium',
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

        <Panel
          title="Top techniques"
          subtitle="Ranked by success rate"
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border-subtle">
            {data.techniqueLeaderboard.slice(0, 6).map((t) => (
              <li key={t.techniqueId} className="px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-text-primary">{t.name}</span>
                  <ImpactChip impact={t.severity} size="xs" className="ml-auto shrink-0" />
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <Bar
                    value={t.successRate}
                    tone={t.successRate > 0.5 ? 'bad' : t.successRate > 0 ? 'warn' : 'good'}
                    className="flex-1"
                  />
                  <span className="shrink-0 text-xs text-text-muted tabular-nums">
                    {t.succeeded}/{t.attempts}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
