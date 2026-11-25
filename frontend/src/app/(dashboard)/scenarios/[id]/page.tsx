'use client';

import { useState, useEffect, Suspense, use } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, AlertTriangle, Lock, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getScenario, startRun, FALLBACK_SCENARIOS } from '@/lib/api';
import type { LabRunResult, RunMode, Scenario, ScenarioId } from '@/lib/types';
import { cn } from '@/lib/utils';
import { InteractiveNetworkSimulator, type SimPacket } from '@/components/marketing/network-simulator';
import { ScenarioWorkbench } from '@/components/scenarios/scenario-workbench';
import { usePreferencesStore } from '@/lib/store/preferences-store';

function ScenarioRunnerContent({ scenarioId }: { scenarioId: ScenarioId }) {
  const searchParams = useSearchParams();
  const { defaultRunMode, init: initPreferences } = usePreferencesStore();
  const queryMode = searchParams.get('mode') as RunMode | null;

  const [scenario, setScenario] = useState<Scenario | null>(
    () => FALLBACK_SCENARIOS.find((s) => s.id === scenarioId) || null
  );
  const [mode, setMode] = useState<RunMode>(queryMode || 'protected');
  const [result, setResult] = useState<LabRunResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [customPackets, setCustomPackets] = useState<{ vulnerable: SimPacket[]; protected: SimPacket[] } | null>(null);

  useEffect(() => {
    initPreferences();
  }, [initPreferences]);

  useEffect(() => {
    // Only apply the stored preference once it's hydrated from localStorage and the user
    // hasn't already picked a mode via the ?mode= query param or the in-page toggle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!queryMode) setMode(defaultRunMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultRunMode]);

  useEffect(() => {
    async function load() {
      const sc = await getScenario(scenarioId);
      if (sc) setScenario(sc);
    }
    load();
  }, [scenarioId]);

  const handleRunStart = async (runMode: RunMode) => {
    setSaving(true);
    setResult(null);
    try {
      setResult(await startRun(scenarioId, runMode));
    } catch {
      // The visual playback is local, so it still runs if the engine is unreachable.
      // The verdict panel simply stays hidden rather than showing a guess.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border-default pb-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm" className="h-8 w-8 p-0">
            <Link href="/scenarios">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-text-primary">
              {scenario ? scenario.name : 'Scenario Runner'}
            </h2>
            {scenario && (
              <p className="text-xs text-text-secondary mt-0.5 max-w-2xl">
                {scenario.riskDemonstrated}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center rounded-md bg-base-950 p-1 border border-border-default self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode('vulnerable')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
              mode === 'vulnerable'
                ? 'bg-warning-bg text-warning border border-warning/30'
                : 'text-text-muted hover:text-text-primary'
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Vulnerable
          </button>
          <button
            type="button"
            onClick={() => setMode('protected')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
              mode === 'protected'
                ? 'bg-accent-500 text-white shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            )}
          >
            <Lock className="h-3.5 w-3.5" />
            Protected
          </button>
        </div>
      </div>

      {(saving || result) && (
        <div
          className={cn(
            'rounded-md border px-4 py-3',
            saving
              ? 'border-border-default bg-base-900'
              : result?.summary.breach
                ? 'border-danger/35 bg-danger-bg'
                : 'border-success/30 bg-success-bg'
          )}
        >
          {saving ? (
            <p className="text-sm text-text-secondary">Adjudicating each step through the control pipeline...</p>
          ) : (
            result && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {result.summary.breach ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  )}
                  <span className="text-sm font-medium text-text-primary">
                    {result.summary.executed} of {result.summary.attempted} actions ran,{' '}
                    {result.summary.blocked} refused
                  </span>
                  {result.summary.decidedBy.length > 0 && (
                    <span className="font-mono text-xs text-text-muted">
                      stopped by {result.summary.decidedBy.join(', ')}
                    </span>
                  )}
                </div>

                <p className="mt-2 text-sm text-text-secondary">{result.verdict}</p>

                {result.summary.missedBy.length > 0 && (
                  <p className="mt-2 text-sm text-text-secondary">
                    <span className="font-medium text-text-primary">Disarmed in this mode: </span>
                    {result.summary.missedBy.map((m) => m.controlName).join(', ')}. Switch to Protected to see each of
                    them fire.
                  </p>
                )}

                <p className="mt-2 text-xs text-text-muted">
                  Adjudicated live by the same fifteen-stage pipeline the Range uses. Nothing is stored.
                </p>
              </>
            )
          )}
        </div>
      )}

      {/* Interactive Scenario Workbench & Payload Studio */}
      <ScenarioWorkbench
        scenarioId={scenarioId}
        mode={mode}
        onApplyCustomPackets={(packets) => setCustomPackets(packets)}
      />

      {/* Packet Tracer Interactive Visual Simulator */}
      <InteractiveNetworkSimulator
        scenarioId={scenarioId}
        defaultMode={mode}
        onModeChangeExternal={setMode}
        onRunStart={handleRunStart}
        customPackets={customPackets || undefined}
      />
    </div>
  );
}

export default function ScenarioRunnerPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const scenarioId = resolvedParams.id as ScenarioId;

  return (
    <Suspense fallback={<div className="p-8 text-center text-text-muted text-sm">Loading runner...</div>}>
      <ScenarioRunnerContent scenarioId={scenarioId} />
    </Suspense>
  );
}
