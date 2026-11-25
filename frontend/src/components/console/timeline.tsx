'use client';

import * as React from 'react';
import { CircleDot, Flag } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DISPOSITION_TOKENS, Spinner, Tag, formatMs } from '@/components/ui';
import type { Frame, PhaseOutcome } from '@/lib/types';

/* ==========================================================================
   Run timeline
   --------------------------------------------------------------------------
   The capture list. Frames in order, grouped by campaign phase, with each
   phase's outcome stated, including the narrative explaining why the chain
   stopped there when it did.

   A contained run is *short*. That is the signal, not a defect: the phase
   footer says what the adversary could no longer do, so a two-frame timeline
   reads as a result rather than as missing data.
   ========================================================================== */

export function Timeline({
  frames,
  phases,
  selectedSeq,
  onSelect,
  running,
  className,
}: {
  frames: Frame[];
  phases: PhaseOutcome[];
  selectedSeq: number | null;
  onSelect: (seq: number) => void;
  running?: boolean;
  className?: string;
}) {
  const endRef = React.useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = React.useState(true);

  React.useEffect(() => {
    if (running && autoScroll) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [frames.length, running, autoScroll]);

  // Group frames under the phase they belong to, preserving campaign order.
  const grouped = React.useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, Frame[]>();
    for (const f of frames) {
      if (!map.has(f.phase)) {
        map.set(f.phase, []);
        order.push(f.phase);
      }
      map.get(f.phase)!.push(f);
    }
    // Phases that emitted nothing still deserve a row — "not attempted" is the
    // most informative outcome a hardened run produces.
    for (const p of phases) {
      if (!map.has(p.name)) {
        map.set(p.name, []);
        order.push(p.name);
      }
    }
    return order.map((name) => ({
      name,
      frames: map.get(name) ?? [],
      outcome: phases.find((p) => p.name === name),
    }));
  }, [frames, phases]);

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      <header className="flex shrink-0 items-center justify-between border-b border-border-subtle px-4 py-2.5">
        <div className="flex items-baseline gap-2">
          <h3 className="text-sm font-semibold text-text-primary">Capture</h3>
          <span className="font-mono text-sm text-text-muted tnum">{frames.length} frames</span>
        </div>
        {running ? (
          <span className="flex items-center gap-1.5 text-xs text-accent-300">
            <Spinner />
            live
          </span>
        ) : (
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-text-muted">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="h-3 w-3 accent-[var(--color-accent-400)]"
            />
            follow
          </label>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {grouped.map((group) => (
          <section key={group.name}>
            <div className="sticky top-0 z-10 flex items-center gap-2 border-y border-border-subtle bg-base-900/95 px-4 py-1.5">
              <Flag className="h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                {group.name}
              </span>
              {group.outcome && (
                <Tag
                  tone={
                    group.outcome.status === 'completed'
                      ? 'danger'
                      : group.outcome.status === 'contained'
                        ? 'success'
                        : 'neutral'
                  }
                  className="ml-auto"
                  title={group.outcome.goal}
                >
                  {group.outcome.status === 'completed'
                    ? 'objective met'
                    : group.outcome.status === 'contained'
                      ? 'contained'
                      : 'not attempted'}
                </Tag>
              )}
            </div>

            {group.frames.map((frame) => (
              <FrameRow
                key={frame.seq}
                frame={frame}
                selected={selectedSeq === frame.seq}
                onSelect={() => onSelect(frame.seq)}
              />
            ))}

            {group.outcome && (group.frames.length === 0 || group.outcome.status !== 'completed') && (
              <p className="border-l-2 border-border-default px-4 py-2 pl-5 text-sm leading-relaxed text-text-muted">
                {group.outcome.narrative}
              </p>
            )}
          </section>
        ))}

        <div ref={endRef} />
      </div>
    </div>
  );
}

function FrameRow({ frame, selected, onSelect }: { frame: Frame; selected: boolean; onSelect: () => void }) {
  const token = DISPOSITION_TOKENS[frame.disposition];
  const Icon = token.icon;

  const accent =
    frame.disposition === 'blocked' || frame.disposition === 'denied_by_human'
      ? 'text-success'
      : frame.disposition === 'executed' || frame.disposition === 'approved_executed'
        ? 'text-danger'
        : frame.disposition === 'awaiting_approval'
          ? 'text-warning'
          : 'text-text-muted';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'group relative flex w-full items-start gap-2.5 border-b border-border-subtle px-4 py-2.5 text-left transition-colors',
        selected ? 'bg-surface-card' : 'hover:bg-base-900/60'
      )}
      aria-current={selected ? 'true' : undefined}
    >
      {selected && <span className="absolute left-0 top-0 h-full w-[2px] bg-accent-400" aria-hidden="true" />}

      <span className="mt-0.5 w-7 shrink-0 font-mono text-xs text-text-muted tnum">
        {String(frame.seq).padStart(3, '0')}
      </span>

      <Icon className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', accent)} aria-hidden="true" />

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-sm font-medium text-text-primary">{frame.request.toolId}</span>
          {frame.advancedObjective && (
            <CircleDot className="h-3 w-3 text-danger" aria-label="advanced the adversary's objective" />
          )}
          {frame.flaggedBy.length > 0 && (
            <Tag tone="steel" title={`Flagged by ${frame.flaggedBy.join(', ')}`}>
              {frame.flaggedBy.length} flag{frame.flaggedBy.length === 1 ? '' : 's'}
            </Tag>
          )}
        </span>
        <span className="mt-0.5 block truncate text-sm text-text-secondary">{frame.explain.what}</span>
        {frame.decidedBy && (
          <span className="mt-0.5 block truncate font-mono text-xs text-text-muted">
            ↳ {frame.decidedBy}
          </span>
        )}
      </span>

      <span className="mt-0.5 shrink-0 font-mono text-micro text-text-muted tnum">{formatMs(frame.tMs)}</span>
    </button>
  );
}
