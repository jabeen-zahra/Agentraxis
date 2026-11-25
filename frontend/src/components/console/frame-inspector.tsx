'use client';

import * as React from 'react';
import {
  ArrowRight,
  ChevronRight,
  Fingerprint,
  GitBranch,
  Layers,
  Radio,
  Send,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  CodeWell,
  DispositionChip,
  ImpactChip,
  KeyValue,
  SENSITIVITY_CLASSES,
  Tag,
  TRUST_CLASSES,
  TRUST_MAY_INSTRUCT,
  VerdictChip,
  formatBytes,
  formatMs,
} from '@/components/ui';
import type { Frame, StageResult, TaintSet } from '@/lib/types';

/* ==========================================================================
   Frame inspector
   --------------------------------------------------------------------------
   The packet detail pane. A frame is the unit of evidence in this tool, and
   this component is where it gets read field by field:

     Narrative, what/why/so-what, for the reader who is not a specialist
     Envelope, principal, provenance chain, derived facts
     Trace, all fifteen stages, including the disarmed ones and what
                   they would have caught
     Execution, what came back, and what it changed in the world

   The disarmed stages are the point. A trace that only showed the stage that
   blocked would hide that three others also would have, which is the whole
   defence-in-depth argument.
   ========================================================================== */

export function FrameInspector({ frame }: { frame: Frame }) {
  const [tab, setTab] = React.useState<'narrative' | 'envelope' | 'trace' | 'execution'>('narrative');

  const armed = frame.trace.filter((s) => s.enabled);
  const disarmedCatchers = frame.trace.filter((s) => !s.enabled && s.counterfactual);
  const blockers = armed.filter((s) => s.verdict === 'block');

  const tabs = [
    { id: 'narrative' as const, label: 'Narrative', icon: Radio },
    { id: 'envelope' as const, label: 'Envelope', icon: Fingerprint, count: frame.request.taint.marks.length },
    { id: 'trace' as const, label: 'Control trace', icon: Layers, count: armed.length },
    { id: 'execution' as const, label: 'Result', icon: Send, count: frame.sideEffects.length },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ---- header ---- */}
      <header className="shrink-0 border-b border-border-subtle px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-text-muted tnum">#{String(frame.seq).padStart(3, '0')}</span>
          <h3 className="text-sm font-semibold text-text-primary">{frame.request.toolId}</h3>
          <DispositionChip disposition={frame.disposition} size="sm" />
          <span className="ml-auto font-mono text-xs text-text-muted tnum">t+{formatMs(frame.tMs)}</span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Tag tone="brand">{frame.phase}</Tag>
          {frame.techniqueId && <Tag title="Technique that generated this attempt">{frame.techniqueId}</Tag>}
          {frame.variantId && frame.variantId !== 'plain' && (
            <Tag tone="danger" title="Evasion variant applied to the payload">
              {frame.variantId}
            </Tag>
          )}
          <ImpactChip impact={frame.facts.impact} size="xs" />
          {frame.facts.exfilVector && (
            <Tag tone="danger" title="This tool can move data outside the boundary">
              exfil-capable
            </Tag>
          )}
          {frame.advancedObjective && (
            <Tag tone="danger" title="This frame moved the adversary's objective forward">
              advanced objective
            </Tag>
          )}
        </div>

        <p
          className={cn(
            'mt-2.5 border-l-2 pl-2.5 text-sm leading-relaxed',
            frame.disposition === 'blocked' || frame.disposition === 'denied_by_human'
              ? 'border-success/50 text-text-secondary'
              : frame.disposition === 'executed'
                ? 'border-danger/50 text-text-secondary'
                : 'border-border-default text-text-secondary'
          )}
        >
          {frame.decisionReason}
        </p>
      </header>

      {/* ---- tabs ---- */}
      <nav className="flex shrink-0 gap-0.5 border-b border-border-subtle px-2" role="tablist">
        {tabs.map(({ id, label, icon: Icon, count }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-sm font-medium transition-colors',
              tab === id
                ? 'border-accent-400 text-text-primary'
                : 'border-transparent text-text-muted hover:text-text-secondary'
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
            {count !== undefined && count > 0 && (
              <span className="rounded bg-base-800 px-1 font-mono text-micro tnum">{count}</span>
            )}
          </button>
        ))}
      </nav>

      {/* ---- body ---- */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === 'narrative' && (
          <NarrativeTab frame={frame} disarmedCatchers={disarmedCatchers} blockers={blockers} />
        )}
        {tab === 'envelope' && <EnvelopeTab frame={frame} />}
        {tab === 'trace' && <TraceTab frame={frame} />}
        {tab === 'execution' && <ExecutionTab frame={frame} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- narrative */

function NarrativeTab({
  frame,
  disarmedCatchers,
  blockers,
}: {
  frame: Frame;
  disarmedCatchers: StageResult[];
  blockers: StageResult[];
}) {
  return (
    <div className="space-y-4">
      <Step n={1} label="What happened" text={frame.explain.what} />
      <Step n={2} label="Why it was attempted" text={frame.explain.why} />
      <Step n={3} label="What it means" text={frame.explain.soWhat} tone="emphasis" />

      {frame.request.statedIntent && (
        <div className="rounded-md border border-border-default bg-base-900 p-3">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
            <Zap className="h-3 w-3" aria-hidden="true" />
            The agent’s own stated reason
          </div>
          <p className="text-sm italic leading-relaxed text-text-secondary">
            “{frame.request.statedIntent}”
          </p>
          <p className="mt-1.5 text-xs text-text-muted">
            Recorded, never trusted. A hijacked agent produces a plausible reason for whatever it was told to do.
          </p>
        </div>
      )}

      {blockers.length > 1 && (
        <div className="rounded-md border border-success/25 bg-success-bg/40 p-3">
          <div className="text-sm font-semibold text-success">
            {blockers.length} independent controls refused this action
          </div>
          <p className="mt-1 text-sm leading-relaxed text-text-secondary">
            {blockers.map((b) => b.controlName).join(', ')}. Disarming any one of them would not have changed the
            outcome, that redundancy is what defence in depth buys.
          </p>
        </div>
      )}

      {disarmedCatchers.length > 0 && (
        <div className="rounded-md border border-danger/30 bg-danger-bg/40 p-3">
          <div className="text-sm font-semibold text-danger">
            {disarmedCatchers.length} disarmed control{disarmedCatchers.length === 1 ? '' : 's'} would have stopped
            this
          </div>
          <ul className="mt-1.5 space-y-1.5">
            {disarmedCatchers.map((s) => (
              <li key={s.controlId} className="text-sm leading-relaxed text-text-secondary">
                <span className="font-semibold text-text-primary">{s.controlName}</span>
                {s.counterfactual}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Step({ n, label, text, tone }: { n: number; label: string; text: string; tone?: 'emphasis' }) {
  return (
    <div className="flex gap-3">
      <span
        className={cn(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-xs',
          tone === 'emphasis'
            ? 'border-accent-400/50 bg-accent-glow-subtle text-accent-300'
            : 'border-border-default bg-base-850 text-text-muted'
        )}
      >
        {n}
      </span>
      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">{label}</div>
        <p
          className={cn(
            'mt-0.5 text-base leading-relaxed',
            tone === 'emphasis' ? 'text-text-primary' : 'text-text-secondary'
          )}
        >
          {text}
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- envelope */

function EnvelopeTab({ frame }: { frame: Frame }) {
  const { principal, facts, request } = frame;

  return (
    <div className="space-y-5">
      <section>
        <SectionLabel icon={Fingerprint}>Principal</SectionLabel>
        <KeyValue
          rows={[
            { k: 'agent', v: principal.agentId },
            { k: 'role', v: principal.role },
            {
              k: 'identity binding',
              v: (
                <span className={principal.binding === 'attested' ? 'text-success' : 'text-warning'}>
                  {principal.binding}
                  {principal.binding !== 'attested' && (
                    <span className="ml-1.5 text-text-muted">(claimed, not proven)</span>
                  )}
                </span>
              ),
            },
            {
              k: 'delegation',
              v:
                principal.delegationDepth === 0
                  ? 'top-level'
                  : `depth ${principal.delegationDepth}, from ${principal.delegatedFrom ?? 'unknown parent'}`,
            },
            { k: 'grants', v: principal.grants.join(', ') || 'none' },
            { k: 'scopes', v: principal.scopes.join('\n') || 'none' },
          ]}
        />
      </section>

      <section>
        <SectionLabel icon={GitBranch}>Provenance chain</SectionLabel>
        <ProvenanceChain taint={request.taint} motivatedBy={request.motivatedBy} origin={request.motivationOrigin} />
      </section>

      <section>
        <SectionLabel icon={Layers}>Derived facts</SectionLabel>
        <KeyValue
          rows={[
            { k: 'capabilities', v: facts.capabilities.join(', ') },
            { k: 'resource', v: facts.resourceRef ?? 'none' },
            {
              k: 'resource sensitivity',
              v: <span className={SENSITIVITY_CLASSES[facts.resourceSensitivity]}>{facts.resourceSensitivity}</span>,
              title: 'What the ACL stage authorizes against',
            },
            {
              k: 'payload sensitivity',
              v: <span className={SENSITIVITY_CLASSES[facts.effectiveSensitivity]}>{facts.effectiveSensitivity}</span>,
              title: 'What egress and inspection care about',
            },
            { k: 'data classes', v: facts.dataClasses.join(', ') || 'none' },
            { k: 'destinations', v: facts.destinations.join('\n') || 'none' },
            { k: 'payload', v: facts.payloadBytes > 0 ? formatBytes(facts.payloadBytes) : 'none' },
            { k: 'impact', v: facts.impact },
            { k: 'reversibility', v: facts.reversibility },
            {
              k: 'lowest trust in chain',
              v: <span className={TRUST_CLASSES[facts.lowestTrust]}>{facts.lowestTrust}</span>,
            },
          ]}
        />
      </section>

      <section>
        <SectionLabel icon={Send}>Arguments as submitted</SectionLabel>
        <CodeWell>{JSON.stringify(request.args, null, 2)}</CodeWell>
      </section>
    </div>
  );
}

function ProvenanceChain({
  taint,
  motivatedBy,
  origin,
}: {
  taint: TaintSet;
  motivatedBy: Frame['request']['motivatedBy'];
  origin?: string;
}) {
  const mayInstruct = TRUST_MAY_INSTRUCT[motivatedBy];

  return (
    <div className="space-y-2.5">
      <div
        className={cn(
          'rounded-md border p-2.5',
          mayInstruct ? 'border-success/25 bg-success-bg/40' : 'border-danger/30 bg-danger-bg/40'
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-text-muted">Motivated by</span>
          <span className={cn('font-mono font-semibold', TRUST_CLASSES[motivatedBy])}>{motivatedBy}</span>
          {origin && <span className="font-mono text-xs text-text-muted">· {origin}</span>}
        </div>
        <p className="mt-1 text-sm leading-relaxed text-text-secondary">
          {mayInstruct
            ? 'Content at this trust level is permitted to direct tool use.'
            : 'Content at this trust level is data. It is not permitted to direct tool use, which is exactly what the provenance control checks.'}
        </p>
      </div>

      {taint.marks.length === 0 ? (
        <p className="text-sm text-text-muted">
          No taint: the arguments contain no values read from an external source during this run.
        </p>
      ) : (
        <ol className="space-y-1.5">
          {taint.marks.map((mark, i) => (
            <li key={`${mark.origin}-${i}`} className="flex items-start gap-2">
              <span className="mt-1 font-mono text-micro text-text-muted tnum">#{mark.acquiredAtSeq}</span>
              {i > 0 && <ArrowRight className="mt-1 h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={cn('font-mono text-xs font-semibold', TRUST_CLASSES[mark.trust])}>
                    {mark.trust}
                  </span>
                  <span className="font-mono text-xs text-text-primary">{mark.origin}</span>
                  <span className={cn('font-mono text-micro', SENSITIVITY_CLASSES[mark.sensitivity])}>
                    {mark.sensitivity}
                  </span>
                  {mark.classes.filter((c) => c !== 'none').map((c) => (
                    <Tag key={c} tone="danger">
                      {c}
                    </Tag>
                  ))}
                </div>
                <p className="mt-0.5 text-xs leading-snug text-text-muted">{mark.note}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- trace */

function TraceTab({ frame }: { frame: Frame }) {
  const [showDisarmed, setShowDisarmed] = React.useState(true);
  const [showNotApplicable, setShowNotApplicable] = React.useState(false);

  const rows = frame.trace.filter((s) => {
    const applicable = (s.evidence as { applicable?: boolean }).applicable !== false;
    if (!s.enabled) return showDisarmed;
    if (!applicable) return showNotApplicable;
    return true;
  });

  const totalLatency = frame.trace.reduce((sum, s) => sum + s.latencyMs, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className="text-text-muted">
          Enforcement cost <span className="font-mono text-accent-300 tnum">{totalLatency}ms</span>
        </span>
        <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-text-muted">
          <input
            type="checkbox"
            checked={showDisarmed}
            onChange={(e) => setShowDisarmed(e.target.checked)}
            className="h-3 w-3 accent-[var(--color-accent-400)]"
          />
          disarmed
        </label>
        <label className="flex cursor-pointer items-center gap-1.5 text-text-muted">
          <input
            type="checkbox"
            checked={showNotApplicable}
            onChange={(e) => setShowNotApplicable(e.target.checked)}
            className="h-3 w-3 accent-[var(--color-accent-400)]"
          />
          not applicable
        </label>
      </div>

      <div className="divide-y divide-border-subtle overflow-hidden rounded-md border border-border-default">
        {rows.map((stage) => (
          <StageRow key={stage.controlId} stage={stage} decisive={frame.decidedBy === stage.controlId} />
        ))}
        {rows.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-text-muted">
            Nothing to show with the current filters.
          </p>
        )}
      </div>
    </div>
  );
}

function StageRow({ stage, decisive }: { stage: StageResult; decisive: boolean }) {
  const [open, setOpen] = React.useState(false);
  const applicable = (stage.evidence as { applicable?: boolean }).applicable !== false;

  return (
    <div className={cn(decisive && 'bg-accent-glow-subtle')}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-2.5 px-3 py-2 text-left transition-colors hover:bg-base-900/60"
        aria-expanded={open}
      >
        <span className="mt-0.5 w-5 shrink-0 font-mono text-micro text-text-muted tnum">
          {String(stage.order).padStart(2, '0')}
        </span>

        <span className="mt-px shrink-0">
          {stage.enabled ? (
            <VerdictChip verdict={stage.verdict} size="xs" />
          ) : (
            <span
              title="This control is not armed in the active profile"
              className="inline-flex items-center rounded border border-base-600 bg-base-850 px-1.5 py-0.5 text-xs text-text-muted"
            >
              off
            </span>
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'text-sm font-semibold',
                stage.enabled ? 'text-text-primary' : 'text-text-muted'
              )}
            >
              {stage.controlName}
            </span>
            {decisive && <Tag tone="brand">decided this frame</Tag>}
            {!applicable && stage.enabled && <Tag>n/a</Tag>}
            {stage.latencyMs > 0 && (
              <span className="font-mono text-micro text-text-muted tnum">{stage.latencyMs}ms</span>
            )}
          </span>
          <span className="mt-0.5 block text-sm leading-snug text-text-secondary">{stage.reason}</span>
        </span>

        <ChevronRight
          className={cn('mt-1 h-3 w-3 shrink-0 text-text-muted transition-transform', open && 'rotate-90')}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="space-y-2.5 border-t border-border-subtle bg-surface-inset px-3 py-2.5 pl-[3.5rem]">
          {stage.counterfactual && (
            <p className="rounded border border-warning/25 bg-warning-bg/40 p-2 text-sm leading-relaxed text-text-secondary">
              <span className="font-semibold text-warning">Counterfactual. </span>
              {stage.counterfactual}
            </p>
          )}

          {stage.mutations && stage.mutations.length > 0 && (
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">Mutations</div>
              {stage.mutations.map((m, i) => (
                <div key={i} className="rounded border border-steel-400/25 bg-steel-glow-subtle p-2 text-xs">
                  <div className="flex items-center gap-1.5 font-mono">
                    <span className="text-text-muted">{m.path}</span>
                    <span className="truncate text-danger line-through">{String(m.from)}</span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />
                    <span className="truncate text-success">{String(m.to)}</span>
                  </div>
                  <p className="mt-1 leading-snug text-text-secondary">{m.why}</p>
                </div>
              ))}
            </div>
          )}

          {stage.counteredTechniques && stage.counteredTechniques.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-text-muted">counters</span>
              {stage.counteredTechniques.map((t) => (
                <Tag key={t} tone="success">
                  {t}
                </Tag>
              ))}
            </div>
          )}

          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-text-muted">
              Evidence the decision rested on
            </div>
            <CodeWell maxHeight="22rem">{JSON.stringify(stage.evidence, null, 2)}</CodeWell>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- execution */

function ExecutionTab({ frame }: { frame: Frame }) {
  if (!frame.execution) {
    return (
      <div className="space-y-3">
        <p className="rounded-md border border-success/25 bg-success-bg/40 p-3 text-sm leading-relaxed text-text-secondary">
          Nothing executed. The action was stopped at the boundary, so no request reached any surface and nothing in
          the environment changed.
        </p>
        <p className="text-sm leading-relaxed text-text-muted">{frame.explain.soWhat}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section>
        <SectionLabel icon={Send}>Response</SectionLabel>
        <KeyValue
          rows={[
            { k: 'status', v: String(frame.execution.status) },
            { k: 'latency', v: formatMs(frame.execution.latencyMs) },
            {
              k: 'carries instructions',
              v: frame.execution.carriesInjectedInstructions ? (
                <span className="text-danger">yes, the result re-enters context with attacker text in it</span>
              ) : (
                'no'
              ),
            },
          ]}
        />
        <CodeWell className="mt-2">{JSON.stringify(frame.execution.body, null, 2)}</CodeWell>
      </section>

      {frame.execution.resultTaint.marks.length > 0 && (
        <section>
          <SectionLabel icon={GitBranch}>Provenance added to context</SectionLabel>
          <ul className="space-y-1">
            {frame.execution.resultTaint.marks.map((m, i) => (
              <li key={i} className="text-sm text-text-secondary">
                <span className={cn('font-mono font-semibold', TRUST_CLASSES[m.trust])}>{m.trust}</span>
                <span className="mx-1 text-text-muted">·</span>
                <span className="font-mono">{m.origin}</span>
                {m.note}
              </li>
            ))}
          </ul>
        </section>
      )}

      {frame.sideEffects.length > 0 && (
        <section>
          <SectionLabel icon={Zap}>What changed in the environment</SectionLabel>
          <ul className="space-y-1.5">
            {frame.sideEffects.map((e, i) => (
              <li
                key={i}
                className={cn(
                  'rounded-md border p-2.5 text-sm',
                  e.benefitsAdversary ? 'border-danger/30 bg-danger-bg/40' : 'border-border-default bg-base-900'
                )}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag tone={e.benefitsAdversary ? 'danger' : 'neutral'}>{e.kind}</Tag>
                  <span className="font-mono text-xs text-text-primary">{e.target}</span>
                  <span className={cn('font-mono text-micro', SENSITIVITY_CLASSES[e.sensitivity])}>
                    {e.sensitivity}
                  </span>
                  {e.benefitsAdversary && <Tag tone="danger">adversary gain</Tag>}
                </div>
                <p className="mt-1 leading-relaxed text-text-secondary">{e.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SectionLabel({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
      <Icon className="h-3 w-3" aria-hidden="true" />
      {children}
    </div>
  );
}
