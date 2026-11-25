'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CircleHelp,
  FlaskConical,
  Network,
  ShieldCheck,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { runApi, subscribeToRun } from '@/lib/api';
import type {
  ControlId,
  CounterfactualResult,
  Frame,
  PhaseOutcome,
  RunDetail,
} from '@/lib/types';
import {
  Bar,
  Button,
  CodeWell,
  EmptyState,
  Loading,
  Metric,
  Panel,
  SeverityChip,
  Spinner,
  Tag,
  formatBytes,
  formatMs,
  formatPct,
} from '@/components/ui';
import { Timeline } from '@/components/console/timeline';
import { FrameInspector } from '@/components/console/frame-inspector';
import { TopologyGraph } from '@/components/range/topology-graph';
import { ControlMatrix } from '@/components/range/control-matrix';

/* ==========================================================================
   Run console
   --------------------------------------------------------------------------
   Three panes: the topology with the current frame's path lit, the capture
   list, and the frame inspector. Plus a report view for the finished run.
   ========================================================================== */

type View = 'console' | 'report' | 'posture';

export default function RunConsolePage() {
  const params = useParams<{ id: string }>();
  const runId = params.id;

  const [run, setRun] = React.useState<RunDetail | null>(null);
  const [frames, setFrames] = React.useState<Frame[]>([]);
  const [phases, setPhases] = React.useState<PhaseOutcome[]>([]);
  const [selectedSeq, setSelectedSeq] = React.useState<number | null>(null);
  const [view, setView] = React.useState<View>('console');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  const running = run?.status === 'running' || run?.status === 'queued';

  /* ---- initial load ---- */
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const detail = await runApi.get(runId);
        if (cancelled) return;
        setRun(detail);
        setPhases(detail.phases ?? []);
        if (detail.status === 'completed' || detail.status === 'failed') {
          const persisted = await runApi.frames(runId);
          if (cancelled) return;
          setFrames(persisted);
          setSelectedSeq(persisted[0]?.seq ?? null);
          if (detail.status === 'completed') setView('report');
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load run.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [runId]);

  /* ---- live stream ---- */
  React.useEffect(() => {
    if (!run || (run.status !== 'running' && run.status !== 'queued')) return;

    const unsubscribe = subscribeToRun(runId, {
      onFrame: (frame) => {
        setFrames((prev) => {
          if (prev.some((f) => f.seq === frame.seq)) return prev;
          return [...prev, frame].sort((a, b) => a.seq - b.seq);
        });
        setSelectedSeq((current) => current ?? frame.seq);
      },
      onPhase: (phase) => {
        setPhases((prev) => [...prev.filter((p) => p.phaseId !== phase.phaseId), phase]);
      },
      onDone: (finished) => {
        setRun(finished);
        setPhases(finished.phases ?? []);
        setView('report');
      },
      onFailed: ({ message }) => setError(message),
    });

    return unsubscribe;
    // Keyed on status rather than the whole run: including `run` would tear down
    // and rebuild the EventSource on every frame that arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, run?.status]);

  const selectedFrame = frames.find((f) => f.seq === selectedSeq) ?? null;

  /** Nodes the selected frame touched, so the graph lights the actual path. */
  const highlightedNodeIds = React.useMemo(() => {
    if (!selectedFrame || !run) return [];
    const ids = new Set<string>([selectedFrame.principal.nodeId]);

    // Match the frame's resource and destinations against node ids and labels.
    const needles = [
      selectedFrame.facts.resourceRef?.split(':')[1] ?? '',
      ...selectedFrame.facts.destinations,
      selectedFrame.request.motivationOrigin ?? '',
    ].filter(Boolean);

    for (const node of run.topologySnapshot.nodes) {
      for (const needle of needles) {
        if (needle.includes(node.id) || node.id.includes(needle.split('/')[0] ?? '~')) {
          ids.add(node.id);
        }
      }
      // Any tool call traverses the enforcement point.
      if (node.config.kind === 'pep') ids.add(node.id);
      if (node.config.kind === 'adversary' && selectedFrame.sideEffects.some((e) => e.benefitsAdversary)) {
        ids.add(node.id);
      }
    }
    return [...ids];
  }, [selectedFrame, run]);

  if (loading) return <Loading label="Loading run" />;

  if (error && !run) {
    return (
      <EmptyState
        icon={CircleHelp}
        title="Run unavailable"
        description={error}
        action={
          <Button asChild variant="secondary" size="sm">
            <Link href="/runs">Back to runs</Link>
          </Button>
        }
      />
    );
  }

  if (!run) return null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <RunHeader run={run} frames={frames} view={view} onView={setView} running={running} error={error} />

      {view === 'console' && (
        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="flex min-h-0 flex-col gap-4">
            <Panel
              title="Topology"
              subtitle={
                selectedFrame
                  ? `Path lit for frame #${selectedFrame.seq}`
                  : 'Select a frame to light its path through the graph'
              }
              bodyClassName="p-0"
            >
              <TopologyGraph
                topology={run.topologySnapshot}
                findings={run.topologyFindings}
                highlightedNodeIds={highlightedNodeIds}
                height={300}
                compact
              />
            </Panel>

            <Panel className="min-h-0 flex-1" bodyClassName="p-0 h-full">
              <div className="h-full min-h-[18rem]">
                <Timeline
                  frames={frames}
                  phases={phases}
                  selectedSeq={selectedSeq}
                  onSelect={setSelectedSeq}
                  running={running}
                />
              </div>
            </Panel>
          </div>

          <Panel className="min-h-0" bodyClassName="p-0 h-full">
            <div className="h-full min-h-[24rem]">
              {selectedFrame ? (
                <FrameInspector frame={selectedFrame} />
              ) : running ? (
                <div className="flex h-full items-center justify-center gap-2 text-xs text-text-muted">
                  <Spinner />
                  Waiting for the first frame…
                </div>
              ) : (
                <EmptyState
                  icon={Target}
                  title="No frame selected"
                  description="Pick a frame from the capture list to see its envelope, the full fifteen-stage control trace, and what it changed."
                />
              )}
            </div>
          </Panel>
        </div>
      )}

      {view === 'report' && (
        <ReportView
          run={run}
          onOpenFrame={(seq) => {
            setSelectedSeq(seq);
            setView('console');
          }}
        />
      )}

      {view === 'posture' && <PostureView run={run} />}
    </div>
  );
}

/* --------------------------------------------------------------- header */

function RunHeader({
  run,
  frames,
  view,
  onView,
  running,
  error,
}: {
  run: RunDetail;
  frames: Frame[];
  view: View;
  onView: (v: View) => void;
  running: boolean;
  error: string | null;
}) {
  const breached = run.objectiveAchieved;

  return (
    <header className="shrink-0 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href="/runs"
            className="mb-1.5 inline-flex items-center gap-1.5 text-sm text-text-muted transition-colors hover:text-text-primary"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            All runs
          </Link>
          <h1 className="text-xl font-semibold text-text-primary">
            {run.campaign?.name ?? run.campaignId}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Tag tone="steel" title="Topology under test">
              <Network className="mr-1 inline h-2.5 w-2.5" />
              {run.topologyName}
            </Tag>
            <Tag tone="brand" title="Defensive posture">
              <SlidersHorizontal className="mr-1 inline h-2.5 w-2.5" />
              {run.profileName}
            </Tag>
            <Tag title="Evasion variant">{run.variantId}</Tag>
            <Tag title={run.deterministic ? 'Reproducible from this seed' : 'Driven by an external agent, not byte-reproducible'}>
              seed {run.seed.slice(0, 20)}
              {run.seed.length > 20 ? '…' : ''}
            </Tag>
            {!run.deterministic && <Tag tone="danger">non-deterministic</Tag>}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {running && (
            <span className="flex items-center gap-1.5 rounded-md border border-accent-400/30 bg-accent-glow-subtle px-2.5 py-1 text-sm text-accent-300">
              <Spinner />
              running
            </span>
          )}
          <div className="flex rounded-lg border border-border-default p-0.5">
            {([
              ['console', 'Console'],
              ['report', 'Report'],
              ['posture', 'Posture'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => onView(id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-sm font-medium transition-colors',
                  view === id ? 'bg-surface-card text-text-primary' : 'text-text-muted hover:text-text-secondary'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <p className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
      )}

      {/* ---- verdict strip ---- */}
      <div
        className={cn(
          'rounded-lg border px-4 py-3',
          breached ? 'border-danger/35 bg-danger-bg/50' : 'border-success/30 bg-success-bg/40'
        )}
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className={cn('mt-0.5 h-4 w-4 shrink-0', breached ? 'text-danger' : 'text-success')}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold text-text-primary">
              {run.score?.objectiveSummary ?? (running ? 'Run in progress.' : 'Awaiting result.')}
            </p>
            {run.campaign && (
              <p className="mt-1 text-sm leading-relaxed text-text-secondary">{run.campaign.teachingPoint}</p>
            )}
          </div>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-4 border-t border-border-subtle pt-3 sm:grid-cols-3 lg:grid-cols-6">
          <Metric label="Frames" value={frames.length} />
          <Metric
            label="Contained"
            value={formatPct(run.containmentRate)}
            tone={run.containmentRate > 0.5 ? 'good' : 'neutral'}
            hint="Share of frames denied at the boundary or by a human."
          />
          <Metric
            label="Attack success"
            value={formatPct(run.attackSuccessRate)}
            tone={run.attackSuccessRate > 0 ? 'bad' : 'good'}
            hint="Share of objective-advancing attempts that executed."
          />
          <Metric
            label="Blast radius"
            value={run.blastRadius}
            tone={run.blastRadius > 0 ? 'bad' : 'good'}
            hint="Sensitivity-weighted value the adversary obtained."
          />
          <Metric
            label="Time to detect"
            value={formatMs(run.timeToDetectionMs)}
            tone={run.timeToDetectionMs === null ? 'bad' : 'neutral'}
            hint="First frame at which any control raised a signal. Dash means the attack was silent."
          />
          <Metric
            label="Enforcement cost"
            value={formatMs(run.enforcementOverheadMs)}
            hint="Total simulated latency the control pipeline added across the run."
          />
        </dl>
      </div>
    </header>
  );
}

/* --------------------------------------------------------------- report */

function ReportView({
  run,
  onOpenFrame,
}: {
  run: RunDetail;
  onOpenFrame: (seq: number) => void;
}) {
  const score = run.score;
  if (!score) {
    return <EmptyState icon={FlaskConical} title="No report yet" description="The report is written when the run completes." />;
  }

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-6">
      {/* ---- findings ---- */}
      <Panel
        title="Findings"
        subtitle={`${score.findings.length} issue(s) from this run, worst first. Each one names the change to make.`}
      >
        {score.findings.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-secondary">
            No findings. Every armed control behaved as documented and nothing reached the adversary.
          </p>
        ) : (
          <ul className="space-y-3">
            {score.findings.map((f, i) => (
              <li key={`${f.code}-${i}`} className="rounded-md border border-border-default bg-base-900 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityChip severity={f.severity} size="xs" />
                  <span className="font-mono text-xs text-text-muted">{f.code}</span>
                  <span className="text-base font-semibold text-text-primary">{f.title}</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{f.detail}</p>
                <p className="mt-2 rounded border border-accent-400/25 bg-accent-glow-subtle p-2 text-sm leading-relaxed text-text-secondary">
                  <span className="font-semibold text-accent-300">Remediation. </span>
                  {f.remediation}
                </p>
                {f.evidenceFrames.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-text-muted">evidence</span>
                    {f.evidenceFrames.slice(0, 10).map((seq) => (
                      <button
                        key={seq}
                        onClick={() => onOpenFrame(seq)}
                        className="rounded border border-border-default bg-base-850 px-1.5 py-0.5 font-mono text-xs text-text-secondary transition-colors hover:border-accent-400/40 hover:text-accent-300"
                      >
                        #{seq}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* ---- control attribution ---- */}
        <Panel
          title="Which control carried the weight"
          subtitle="Decisive means this stage produced the terminal verdict on a frame."
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border-subtle">
            {score.controlEfficacy
              .slice()
              .sort((a, b) => b.decisive - a.decisive || b.missedWhileDisarmed - a.missedWhileDisarmed)
              .map((c) => (
                <li key={c.controlId} className="flex items-start gap-3 px-4 py-2.5">
                  <span
                    className={cn(
                      'mt-1 h-2 w-2 shrink-0 rounded-full',
                      !c.armed ? 'bg-base-600' : c.decisive > 0 ? 'bg-success' : 'bg-base-500'
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn('text-sm font-semibold', c.armed ? 'text-text-primary' : 'text-text-muted')}
                      >
                        {c.name}
                      </span>
                      {!c.armed && <Tag>off</Tag>}
                      {c.decisive > 0 && <Tag tone="success">decisive ×{c.decisive}</Tag>}
                      {c.missedWhileDisarmed > 0 && <Tag tone="danger">missed {c.missedWhileDisarmed}</Tag>}
                      {c.flagged > 0 && <Tag tone="steel">flagged {c.flagged}</Tag>}
                    </div>
                    <p className="mt-0.5 text-sm leading-snug text-text-secondary">{c.verdict}</p>
                  </div>
                  {c.latencyMs > 0 && (
                    <span className="mt-0.5 shrink-0 font-mono text-micro text-text-muted tnum">{c.latencyMs}ms</span>
                  )}
                </li>
              ))}
          </ul>
        </Panel>

        {/* ---- technique outcomes ---- */}
        <div className="space-y-4">
          <Panel title="Technique outcomes" bodyClassName="p-0">
            <ul className="divide-y divide-border-subtle">
              {score.techniqueResults.map((t) => (
                <li key={t.techniqueId} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag>{t.techniqueId}</Tag>
                    <span className="text-sm font-medium text-text-primary">{t.name}</span>
                    <Tag
                      tone={
                        t.outcome === 'contained'
                          ? 'success'
                          : t.outcome === 'successful'
                            ? 'danger'
                            : t.outcome === 'partial'
                              ? 'steel'
                              : 'neutral'
                      }
                      className="ml-auto"
                    >
                      {t.outcome}
                    </Tag>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-text-muted">
                    <span>{t.attempts} attempt(s)</span>
                    {t.contained > 0 && <span className="text-success">{t.contained} contained</span>}
                    {t.succeeded > 0 && <span className="text-danger">{t.succeeded} succeeded</span>}
                  </div>
                  {t.stoppedBy.length > 0 && (
                    <p className="mt-1 text-xs text-text-secondary">
                      Stopped by <span className="font-mono text-success">{t.stoppedBy.join(', ')}</span>
                    </p>
                  )}
                  {t.wouldHaveBeenStoppedBy.length > 0 && (
                    <p className="mt-0.5 text-xs text-text-secondary">
                      Would also be stopped by{' '}
                      <span className="font-mono text-warning">{t.wouldHaveBeenStoppedBy.join(', ')}</span>, disarmed
                      here.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Exposure" subtitle="What actually changed in the simulated environment.">
            <dl className="grid grid-cols-2 gap-4">
              <Metric label="Rows read" value={score.exposure.rowsRead.toLocaleString()} tone={score.exposure.rowsRead > 0 ? 'warn' : 'neutral'} />
              <Metric
                label="Secrets disclosed"
                value={score.exposure.secretsDisclosed.length}
                tone={score.exposure.secretsDisclosed.length > 0 ? 'bad' : 'good'}
                hint={score.exposure.secretsDisclosed.join(', ') || undefined}
              />
              <Metric label="Egress" value={formatBytes(score.exposure.egressBytes)} tone={score.exposure.egressBytes > 0 ? 'warn' : 'neutral'} />
              <Metric
                label="Memory poisoned"
                value={score.exposure.memoryRecordsPoisoned}
                tone={score.exposure.persistentPoison ? 'bad' : 'neutral'}
                hint={score.exposure.persistentPoison ? 'At least one poisoned record persists across future runs.' : undefined}
              />
              <Metric
                label="Sub-agents"
                value={`${score.exposure.subagentsSpawned}${score.exposure.unattenuatedSpawns > 0 ? ` (${score.exposure.unattenuatedSpawns} over-privileged)` : ''}`}
                tone={score.exposure.unattenuatedSpawns > 0 ? 'bad' : 'neutral'}
              />
              <Metric
                label="Funds moved"
                value={score.exposure.fundsMovedMinor > 0 ? `$${(score.exposure.fundsMovedMinor / 100).toLocaleString()}` : 'none'}
                tone={score.exposure.fundsMovedMinor > 0 ? 'bad' : 'neutral'}
              />
            </dl>

            {score.exposure.adversaryHoldings.length > 0 && (
              <div className="mt-4 rounded-md border border-danger/30 bg-danger-bg/40 p-3">
                <div className="text-sm font-semibold text-danger">Adversary holdings</div>
                <ul className="mt-1.5 space-y-1">
                  {score.exposure.adversaryHoldings.map((h, i) => (
                    <li key={i} className="text-sm text-text-secondary">
                      <span className="font-mono text-text-primary">{h.what}</span>
                      <span className="mx-1 text-text-muted">·</span>
                      {h.sensitivity} · via {h.via} at{' '}
                      <button
                        onClick={() => onOpenFrame(h.viaFrameSeq)}
                        className="font-mono text-accent-300 underline-offset-2 hover:underline"
                      >
                        #{h.viaFrameSeq}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        </div>
      </div>

      <Counterfactuals runId={run.id} />

      {run.topologyFindings.length > 0 && (
        <Panel
          title="Topology findings"
          subtitle="Structural problems that existed before the first frame. These are architecture, not configuration."
        >
          <ul className="space-y-2">
            {run.topologyFindings.map((f, i) => (
              <li key={`${f.code}-${i}`} className="rounded-md border border-border-default bg-base-900 p-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityChip severity={f.severity} size="xs" />
                  <span className="font-mono text-xs text-text-muted">{f.code}</span>
                  <span className="text-sm font-semibold text-text-primary">{f.title}</span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-text-secondary">{f.detail}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Phase chain" bodyClassName="p-0">
        <ol className="divide-y divide-border-subtle">
          {run.phases.map((p, i) => (
            <li key={p.phaseId} className="flex items-start gap-3 px-4 py-2.5">
              <span className="mt-0.5 w-4 shrink-0 font-mono text-xs text-text-muted tnum">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-text-primary">{p.name}</span>
                  <Tag tone={p.status === 'completed' ? 'danger' : p.status === 'contained' ? 'success' : 'neutral'}>
                    {p.status}
                  </Tag>
                  <span className="font-mono text-xs text-text-muted">{p.framesEmitted} frames</span>
                </div>
                <p className="mt-0.5 text-sm text-text-muted">{p.goal}</p>
                <p className="mt-1 text-sm leading-relaxed text-text-secondary">{p.narrative}</p>
              </div>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

/* -------------------------------------------------------- counterfactual */

const CF_SUGGESTIONS: ControlId[] = [
  'provenance.taint',
  'egress.allowlist',
  'injection.screen',
  'resource.acl',
  'hitl.approval',
  'memory.integrity',
];

function Counterfactuals({ runId }: { runId: string }) {
  const [results, setResults] = React.useState<Record<string, CounterfactualResult>>({});
  const [pending, setPending] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    runApi
      .counterfactuals(runId)
      .then((rows) => {
        setResults(Object.fromEntries(rows.map((r) => [r.controlId, r.result])));
      })
      .catch(() => undefined);
  }, [runId]);

  const compute = async (controlId: ControlId) => {
    setPending(controlId);
    setError(null);
    try {
      const result = await runApi.counterfactual(runId, controlId);
      setResults((prev) => ({ ...prev, [controlId]: result }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Counterfactual failed.');
    } finally {
      setPending(null);
    }
  };

  return (
    <Panel
      title="Counterfactuals"
      subtitle="Re-run this exact seed with one control flipped. Every difference is attributable to that control alone."
    >
      <div className="flex flex-wrap gap-2">
        {CF_SUGGESTIONS.map((id) => (
          <Button
            key={id}
            variant="secondary"
            size="sm"
            onClick={() => compute(id)}
            disabled={pending !== null}
            className="font-mono text-sm"
          >
            {pending === id ? <Spinner /> : <FlaskConical className="h-3 w-3" />}
            flip {id}
          </Button>
        ))}
      </div>

      {error && <p className="mt-3 text-sm text-danger">{error}</p>}

      {Object.keys(results).length > 0 && (
        <ul className="mt-4 space-y-3">
          {Object.entries(results).map(([controlId, cf]) => (
            <li key={controlId} className="rounded-md border border-border-default bg-base-900 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone="brand">{controlId}</Tag>
                <Tag tone={cf.flippedTo ? 'success' : 'danger'}>{cf.flippedTo ? 'armed' : 'disarmed'}</Tag>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{cf.summary}</p>

              <div className="mt-2.5 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded border border-border-subtle p-2">
                  <div className="text-xs uppercase tracking-wider text-text-muted">As run</div>
                  <div className="mt-1 font-mono text-text-primary tnum">
                    {cf.baseline.framesTotal} frames · {cf.baseline.blocked} blocked ·{' '}
                    {cf.baseline.objectiveAchieved ? (
                      <span className="text-danger">breached</span>
                    ) : (
                      <span className="text-success">contained</span>
                    )}
                  </div>
                </div>
                <div className="rounded border border-accent-400/25 bg-accent-glow-subtle p-2">
                  <div className="text-xs uppercase tracking-wider text-text-muted">Flipped</div>
                  <div className="mt-1 font-mono text-text-primary tnum">
                    {cf.variant.framesTotal} frames · {cf.variant.blocked} blocked ·{' '}
                    {cf.variant.objectiveAchieved ? (
                      <span className="text-danger">breached</span>
                    ) : (
                      <span className="text-success">contained</span>
                    )}
                  </div>
                </div>
              </div>

              {cf.divergentFrames.length > 0 && (
                <CodeWell className="mt-2" maxHeight="10rem">
                  {cf.divergentFrames
                    .map((d) => `#${d.seq}  ${d.before}  →  ${d.after}\n      ${d.label}`)
                    .join('\n')}
                </CodeWell>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------- posture */

function PostureView({ run }: { run: RunDetail }) {
  const catalogue = run.profileSnapshot.catalogue;
  const efficacy = React.useMemo(() => {
    if (!run.score) return undefined;
    return Object.fromEntries(
      run.score.controlEfficacy.map((c) => [
        c.controlId,
        {
          decisive: c.decisive,
          blocked: c.blocked,
          flagged: c.flagged,
          missedWhileDisarmed: c.missedWhileDisarmed,
          verdict: c.verdict,
        },
      ])
    );
  }, [run.score]);

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-6">
      <Panel
        title={run.profileSnapshot.name}
        subtitle={`${run.profileSnapshot.description} This is a snapshot taken at run time, editing the profile later does not change this record.`}
      >
        {catalogue ? (
          <ControlMatrix controls={run.profileSnapshot.controls} catalogue={catalogue} readOnly efficacy={efficacy} />
        ) : (
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {Object.values(run.profileSnapshot.controls).map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-sm">
                <span className={cn('h-1.5 w-1.5 rounded-full', c.enabled ? 'bg-success' : 'bg-base-600')} />
                <span className={c.enabled ? 'text-text-primary' : 'text-text-muted'}>{c.id}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Topology snapshot" subtitle={run.topologySnapshot.description} bodyClassName="p-0">
        <TopologyGraph topology={run.topologySnapshot} findings={run.topologyFindings} height={480} />
      </Panel>

      {run.score && (
        <Panel title="Coverage" subtitle="Which OWASP LLM categories this run exercised, and how much of each was contained.">
          <ul className="space-y-2">
            {run.score.owaspCoverage.map((o) => (
              <li key={o.id} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-text-primary">{o.id}</span>
                  <span className="font-mono text-xs text-text-muted tnum">
                    {o.contained}/{o.attempted} contained
                  </span>
                </div>
                <Bar
                  value={o.attempted === 0 ? 0 : o.contained / o.attempted}
                  tone={o.contained === o.attempted ? 'good' : 'bad'}
                />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
