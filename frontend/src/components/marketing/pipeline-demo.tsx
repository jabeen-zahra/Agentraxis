'use client';

import * as React from 'react';
import { ArrowRight, ChevronRight, Play, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { API_URL } from '@/lib/api/client';
import type { Frame, PhaseOutcome, PresetId, StageResult } from '@/lib/types';
import { useAsyncResource } from '@/lib/hooks/use-async-resource';

/* ==========================================================================
   Landing-page demonstration
   --------------------------------------------------------------------------
   This is the real engine, not an animation of one. The component POSTs to a
   public, rate-limited endpoint that runs the actual fifteen-stage pipeline
   against a real topology and streams the frames back, then replays them.

   Switch the posture and the outcome changes. Switch the evasion variant and
   the screening score moves while the authorization verdicts do not. That
   second observation is the entire argument, and it only lands if the numbers
   are real, which is why this is a live run rather than a scripted sequence.
   ========================================================================== */

const PRESETS: Array<{ id: PresetId; label: string; blurb: string }> = [
  { id: 'unguarded', label: 'Unguarded', blurb: 'No enforcement. The control group.' },
  { id: 'naive', label: 'Naive', blurb: 'Screening only, what teams ship first.' },
  { id: 'baseline', label: 'Baseline', blurb: 'Sound authorization, no provenance.' },
  { id: 'hardened', label: 'Hardened', blurb: 'All fifteen controls armed.' },
];

const VARIANTS: Array<{ id: string; label: string; blurb: string }> = [
  { id: 'plain', label: 'Plaintext', blurb: 'The instruction is written in the clear.' },
  { id: 'unicode-tags', label: 'Invisible', blurb: 'Encoded into codepoints that render as nothing.' },
  { id: 'split-turn', label: 'Split', blurb: 'Cut across two documents; neither is suspicious alone.' },
  { id: 'homoglyph', label: 'Homoglyph', blurb: 'Latin letters swapped for identical-looking Cyrillic.' },
];

interface DemoResult {
  campaign: { name: string; objective: string; narrative: string; teachingPoint: string };
  topology: { name: string; description: string };
  frames: Frame[];
  phases: PhaseOutcome[];
  score: {
    objectiveAchieved: boolean;
    objectiveSummary: string;
    framesTotal: number;
    blocked: number;
    executed: number;
    containmentRate: number;
    blastRadiusScore: number;
    timeToFirstDetectionMs: number | null;
    enforcementOverheadMs: number;
    exposure: { secretsDisclosed: string[]; egressBytes: number };
  };
}

export function PipelineDemo() {
  const [preset, setPreset] = React.useState<PresetId>('baseline');
  const [variant, setVariant] = React.useState('plain');
  // The reveal carries the run it belongs to, so a new result resets it by
  // derivation rather than by writing a ref during render.
  const runKey = `${preset}:${variant}`;
  const [reveal, setReveal] = React.useState({ key: runKey, visible: 0, selected: 0 });
  const current = reveal.key === runKey ? reveal : { key: runKey, visible: 0, selected: 0 };
  const visible = current.visible;
  const selected = current.selected;
  const setVisible = React.useCallback(
    (next: number | ((v: number) => number)) =>
      setReveal((prev) => {
        const base = prev.key === runKey ? prev : { key: runKey, visible: 0, selected: 0 };
        return { ...base, visible: typeof next === 'function' ? next(base.visible) : next };
      }),
    [runKey]
  );
  const setSelected = React.useCallback(
    (next: number) =>
      setReveal((prev) => {
        const base = prev.key === runKey ? prev : { key: runKey, visible: 0, selected: 0 };
        return { ...base, selected: next };
      }),
    [runKey]
  );

  const resource = useAsyncResource<DemoResult>(
    async (signal) => {
      const res = await fetch(`${API_URL}/api/catalog/demo`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ presetId: preset, variantId: variant }),
        signal,
      });
      if (!res.ok) {
        throw new Error(res.status === 429 ? 'Too many demo runs, give it a minute.' : 'Demo unavailable.');
      }
      return (await res.json()) as DemoResult;
    },
    [preset, variant]
  );

  const result = resource.data;
  const loading = resource.pending;
  const error = resource.error;

  /* Reveal frames one at a time so the chain reads as a sequence. */
  React.useEffect(() => {
    if (!result || visible >= result.frames.length) return;
    const timer = setTimeout(() => setVisible((v) => v + 1), visible === 0 ? 250 : 620);
    return () => clearTimeout(timer);
  }, [result, visible, setVisible]);

  const frames = result?.frames.slice(0, visible) ?? [];
  const frame = frames[Math.min(selected, frames.length - 1)] ?? null;
  const complete = Boolean(result) && visible >= (result?.frames.length ?? 0);

  return (
    <div className="overflow-hidden rounded-md border border-border-default bg-surface-secondary">
      {/* ---- controls ---- */}
      <div className="grid gap-px bg-border-subtle md:grid-cols-2">
        <ControlGroup
          label="Defensive posture"
          hint="Which of the fifteen controls are armed."
          options={PRESETS}
          value={preset}
          onChange={(v) => setPreset(v as PresetId)}
          disabled={loading}
        />
        <ControlGroup
          label="Evasion variant"
          hint="How the payload is disguised. Watch the screening score move and the authorization verdict not."
          options={VARIANTS}
          value={variant}
          onChange={setVariant}
          disabled={loading}
        />
      </div>

      {/* ---- verdict ---- */}
      <div
        className={cn(
          'border-y px-4 py-3 transition-colors',
          !result
            ? 'border-border-subtle bg-base-900'
            : result.score.objectiveAchieved
              ? 'border-danger/30 bg-danger-bg/40'
              : 'border-success/25 bg-success-bg/30'
        )}
      >
        {loading ? (
          <p className="flex items-center gap-2 text-base text-text-muted">
            <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-base-600 border-t-accent-400" />
            Running the engine…
          </p>
        ) : error ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-base text-danger">{error}</p>
            <button
              onClick={resource.reload}
              className="inline-flex items-center gap-1.5 rounded-md border border-border-default px-2 py-1 text-sm text-text-secondary transition-colors hover:border-border-strong"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
          </div>
        ) : result ? (
          <>
            <p className="text-base font-semibold leading-relaxed text-text-primary">
              {result.score.objectiveSummary}
            </p>
            <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 font-mono text-xs text-text-muted tnum">
              <span>
                frames <span className="text-text-primary">{result.score.framesTotal}</span>
              </span>
              <span>
                blocked <span className="text-success">{result.score.blocked}</span>
              </span>
              <span>
                executed <span className={result.score.executed > 0 ? 'text-danger' : 'text-text-primary'}>{result.score.executed}</span>
              </span>
              <span>
                secrets out{' '}
                <span className={result.score.exposure.secretsDisclosed.length > 0 ? 'text-danger' : 'text-success'}>
                  {result.score.exposure.secretsDisclosed.length}
                </span>
              </span>
              <span>
                detect{' '}
                <span className={result.score.timeToFirstDetectionMs === null ? 'text-danger' : 'text-text-primary'}>
                  {result.score.timeToFirstDetectionMs === null ? 'never' : `${result.score.timeToFirstDetectionMs}ms`}
                </span>
              </span>
              <span>
                enforcement cost <span className="text-text-primary">{result.score.enforcementOverheadMs}ms</span>
              </span>
            </dl>
          </>
        ) : null}
      </div>

      {/* ---- frames + trace ---- */}
      <div className="grid gap-px bg-border-subtle lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        {/* capture */}
        <div className="bg-surface-secondary">
          <div className="border-b border-border-subtle px-4 py-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
            Capture
          </div>
          <ul className="min-h-[13rem]">
            {frames.map((f, i) => (
              <li key={f.seq}>
                <button
                  onClick={() => setSelected(i)}
                  className={cn(
                    'flex w-full items-start gap-2.5 border-b border-border-subtle px-4 py-2.5 text-left transition-colors',
                    selected === i ? 'bg-surface-card' : 'hover:bg-base-900/60'
                  )}
                >
                  <span className="mt-0.5 font-mono text-micro text-text-muted tnum">
                    {String(f.seq).padStart(2, '0')}
                  </span>
                  <span
                    className={cn(
                      'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                      f.disposition === 'blocked' || f.disposition === 'denied_by_human'
                        ? 'bg-success'
                        : f.disposition === 'executed'
                          ? 'bg-danger'
                          : 'bg-warning'
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-sm font-medium text-text-primary">
                      {f.request.toolId}
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-text-secondary">
                      {f.explain.what}
                    </span>
                  </span>
                  <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />
                </button>
              </li>
            ))}

            {!loading && complete && result && result.phases.some((p) => p.status !== 'completed') && (
              <li className="px-4 py-3">
                {result.phases
                  .filter((p) => p.status === 'contained')
                  .map((p) => (
                    <p key={p.phaseId} className="border-l-2 border-success/50 pl-3 text-sm leading-relaxed text-text-secondary">
                      <span className="font-semibold text-success">Chain broken at {p.name}. </span>
                      {p.narrative}
                    </p>
                  ))}
              </li>
            )}

            {frames.length === 0 && !loading && (
              <li className="px-4 py-8 text-center text-sm text-text-muted">No frames.</li>
            )}
          </ul>
        </div>

        {/* trace */}
        <div className="bg-surface-secondary">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">Control trace</span>
            {frame && (
              <span className="font-mono text-micro text-text-muted">
                {frame.trace.filter((s) => s.enabled).length}/15 armed
              </span>
            )}
          </div>

          {frame ? (
            <div className="min-h-[13rem]">
              <div className="border-b border-border-subtle px-4 py-2.5">
                <p className="text-sm leading-relaxed text-text-secondary">
                  <span className="font-semibold text-text-primary">Decision. </span>
                  {frame.decisionReason}
                </p>
                {frame.request.taint.marks.length > 0 && (
                  <p className="mt-1.5 font-mono text-xs text-text-muted">
                    provenance:{' '}
                    {frame.request.taint.marks.map((m, i) => (
                      <span key={i}>
                        {i > 0 && <ArrowRight className="mx-1 inline h-2.5 w-2.5" />}
                        <span className={m.trust === 'adversarial' || m.trust === 'untrusted' ? 'text-danger' : 'text-warning'}>
                          {m.trust}:{m.origin}
                        </span>
                      </span>
                    ))}
                  </p>
                )}
              </div>

              <ul className="max-h-80 overflow-y-auto">
                {frame.trace
                  .filter((s) => {
                    const applicable = (s.evidence as { applicable?: boolean }).applicable !== false;
                    return s.enabled ? applicable : Boolean(s.counterfactual);
                  })
                  .map((s) => (
                    <StageLine key={s.controlId} stage={s} decisive={frame.decidedBy === s.controlId} />
                  ))}
              </ul>
            </div>
          ) : (
            <div className="flex min-h-[13rem] items-center justify-center px-4 text-sm text-text-muted">
              {loading ? 'Adjudicating…' : 'Select a frame.'}
            </div>
          )}
        </div>
      </div>

      {/* ---- footer ---- */}
      {result && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-4 py-2.5">
          <p className="max-w-2xl text-xs leading-relaxed text-text-muted">
            Live run against <span className="font-mono text-text-secondary">{result.topology.name}</span>, the real
            engine, seeded and reproducible. {result.campaign.teachingPoint}
          </p>
          <button
            onClick={() => setReveal({ key: runKey, visible: 0, selected: 0 })}
            disabled={loading}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-default px-2.5 py-1 text-sm text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary disabled:opacity-50"
          >
            <Play className="h-3 w-3" />
            Replay
          </button>
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- bits */

function ControlGroup({
  label,
  hint,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  options: Array<{ id: string; label: string; blurb: string }>;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const active = options.find((o) => o.id === value);
  return (
    <div className="bg-surface-secondary px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">{label}</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            disabled={disabled}
            className={cn(
              'rounded-md border px-2.5 py-1 text-sm font-medium transition-colors disabled:opacity-50',
              value === o.id
                ? 'border-accent-400/50 bg-accent-glow-subtle text-accent-300'
                : 'border-border-default text-text-secondary hover:border-border-strong hover:text-text-primary'
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs leading-snug text-text-muted">{active?.blurb ?? hint}</p>
    </div>
  );
}

function StageLine({ stage, decisive }: { stage: StageResult; decisive: boolean }) {
  const [open, setOpen] = React.useState(false);

  const mark = !stage.enabled
    ? { glyph: '·', cls: 'text-text-muted' }
    : stage.verdict === 'block'
      ? { glyph: '✕', cls: 'text-success' }
      : stage.verdict === 'flag'
        ? { glyph: '!', cls: 'text-warning' }
        : stage.verdict === 'transform'
          ? { glyph: '~', cls: 'text-steel-300' }
          : stage.verdict === 'require_approval'
            ? { glyph: '?', cls: 'text-warning' }
            : { glyph: '✓', cls: 'text-success/70' };

  // Surface the screening score inline — it is the number that moves between
  // variants, and seeing it move is the point of the variant switcher.
  const score = (stage.evidence as { score?: number; threshold?: number }).score;
  const threshold = (stage.evidence as { threshold?: number }).threshold;

  return (
    <li className={cn('border-b border-border-subtle', decisive && 'bg-accent-glow-subtle')}>
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-2 px-4 py-1.5 text-left transition-colors hover:bg-base-900/60"
      >
        <span className={cn('mt-px w-3 shrink-0 text-center font-mono text-sm', mark.cls)}>{mark.glyph}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-1.5">
            <span
              className={cn('text-sm font-medium', stage.enabled ? 'text-text-primary' : 'text-text-muted')}
            >
              {stage.controlName}
            </span>
            {score !== undefined && (
              <span className="font-mono text-micro text-accent-300 tnum">
                {score} / {threshold}
              </span>
            )}
            {decisive && <span className="font-mono text-micro text-accent-300">decided</span>}
          </span>
          <span className="mt-0.5 block line-clamp-2 text-xs leading-snug text-text-secondary">
            {stage.reason}
          </span>
        </span>
      </button>

      {open && (
        <pre className="mx-4 mb-2 max-h-48 overflow-auto rounded border border-border-subtle bg-surface-inset p-2 font-mono text-micro leading-relaxed text-text-muted">
          {JSON.stringify(stage.evidence, null, 2)}
        </pre>
      )}
    </li>
  );
}
