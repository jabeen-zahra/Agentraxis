/* ==========================================================================
   In-process event bus for live run streams.
   --------------------------------------------------------------------------
   Single-process only, which is correct for this deployment and wrong the
   moment there are two. The replacement is Redis pub/sub or Postgres LISTEN —
   the emit/subscribe shape here is deliberately the same either way, so that
   swap touches this file and nothing else.
   ========================================================================== */

import { EventEmitter } from 'node:events';
import type { Frame } from '../../core/model/frame';
import type { PhaseOutcome } from '../../core/engine/scoring';

export const runEvents = new EventEmitter();
// A busy run has one listener per connected viewer; the default cap of 10 is low.
runEvents.setMaxListeners(200);

export type RunStreamEvent =
  | { type: 'frame'; frame: Frame }
  | { type: 'phase'; phase: PhaseOutcome }
  | { type: 'done'; run: unknown }
  | { type: 'failed'; message: string };

export function emitFrame(runId: string, frame: Frame) {
  runEvents.emit(`frame:${runId}`, frame);
}

export function emitPhase(runId: string, phase: PhaseOutcome) {
  runEvents.emit(`phase:${runId}`, phase);
}

export function emitRunDone(runId: string, run: unknown) {
  runEvents.emit(`done:${runId}`, run);
}

export function emitRunFailed(runId: string, message: string) {
  runEvents.emit(`failed:${runId}`, message);
}
