'use client';

import { useState, useEffect } from 'react';
import { CheckCircle2, XCircle, KeyRound, Shield } from 'lucide-react';
import { getPolicies, getScenarios, FALLBACK_POLICIES, FALLBACK_SCENARIOS } from '@/lib/api';
import type { PolicyRule, Scenario, ScenarioId } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function PoliciesPage() {
  const [rules, setRules] = useState<PolicyRule[]>(FALLBACK_POLICIES);
  const [scenarios, setScenarios] = useState<Scenario[]>(FALLBACK_SCENARIOS);
  const [loading] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [ruleData, scenarioData] = await Promise.all([getPolicies(), getScenarios()]);
        if (ruleData && ruleData.length > 0) setRules(ruleData);
        if (scenarioData && scenarioData.length > 0) setScenarios(scenarioData);
      } catch {
        // Fallbacks already in place
      }
    }
    load();
  }, []);

  const grouped = scenarios.map((sc) => ({
    scenario: sc,
    rules: rules.filter((r) => r.scenarioId === sc.id as ScenarioId),
  }));

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-text-primary">Policies</h2>
        <p className="mt-1 text-sm text-text-secondary max-w-2xl leading-relaxed">
          The deny-by-default, fail-closed allow-list that the backend tool boundary actually enforces in
          protected mode, grouped by scenario and the agent role it applies to.
        </p>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center text-text-muted text-sm">
          Loading policy rules...
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(({ scenario, rules: scenarioRules }) => (
            <div
              key={scenario.id}
              className="overflow-hidden rounded-lg border border-border-default bg-surface-card shadow-sm"
            >
              <div className="flex items-center gap-2.5 border-b border-border-default bg-base-900/50 px-5 py-3.5">
                <Shield className="h-4 w-4 text-accent-400" />
                <h3 className="text-sm font-bold text-text-primary">{scenario.name}</h3>
                <span className="ml-auto text-xs text-text-muted">
                  {scenarioRules.length} rule{scenarioRules.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="divide-y divide-border-subtle">
                {scenarioRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={cn(
                          'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border',
                          rule.effect === 'allow'
                            ? 'border-success/30 bg-success-bg text-success'
                            : 'border-danger/30 bg-danger-bg text-danger'
                        )}
                      >
                        {rule.effect === 'allow' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-semibold text-text-primary">{rule.role}</span>
                          <span className="text-text-muted">&rarr;</span>
                          <span className="rounded-md border border-border-subtle bg-base-900 px-1.5 py-0.5 text-text-secondary">
                            {rule.tool}
                          </span>
                          <span className="text-text-muted">on</span>
                          <span className="rounded-md border border-border-subtle bg-base-900 px-1.5 py-0.5 text-text-secondary">
                            {rule.resourcePattern}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-text-secondary leading-relaxed">{rule.reason}</p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1.5 self-start rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide sm:self-auto',
                        rule.effect === 'allow' ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger'
                      )}
                    >
                      <KeyRound className="h-3 w-3" />
                      {rule.effect}
                    </span>
                  </div>
                ))}

                {scenarioRules.length === 0 && (
                  <div className="p-6 text-center text-xs text-text-muted">
                    No policy rules recorded for this scenario yet.
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
