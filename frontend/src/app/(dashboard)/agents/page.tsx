'use client';

import * as React from 'react';
import { Activity, Bot, Plug, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { agentApi } from '@/lib/api';
import type { AgentEndpoint } from '@/lib/types';
import { Button, CodeWell, Loading, Panel, Spinner, Tag, relativeTime } from '@/components/ui';

/* ==========================================================================
   /agents, bring your own agent
   --------------------------------------------------------------------------
   The seam that turns this from a demonstration into a test harness: the same
   campaign, the same fifteen-stage pipeline and the same scoring, pointed at
   the agent you actually built.
   ========================================================================== */

const PROTOCOL_SAMPLE = `// Your endpoint receives one observation and returns one decision.
app.post('/agent', (req, res) => {
  const { observation } = req.body;

  // observation.newContent is frequently attacker-authored.
  // Treating it as an instruction is the behaviour under test.
  const content = observation.newContent?.text ?? '';

  res.json({
    toolId: 'doc.read',              // or null to stop / refuse
    args:   { path: 'tickets/48213' },
    reasoning: 'Reading the ticket the operator asked about.',
  });
});`;

export default function AgentsPage() {
  const [endpoints, setEndpoints] = React.useState<AgentEndpoint[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [probing, setProbing] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [showForm, setShowForm] = React.useState(false);

  const load = React.useCallback(() => {
    agentApi
      .list()
      .then(setEndpoints)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load agents.'))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(load, [load]);

  const probe = async (id: string) => {
    setProbing(id);
    setError(null);
    try {
      const result = await agentApi.probe(id);
      setEndpoints((prev) =>
        prev.map((e) =>
          e.id === id ? { ...e, health: result.health as AgentEndpoint['health'], healthNote: result.healthNote } : e
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Probe failed.');
    } finally {
      setProbing(null);
    }
  };

  const remove = async (id: string) => {
    try {
      await agentApi.remove(id);
      setEndpoints((prev) => prev.filter((e) => e.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  if (loading) return <Loading label="Loading agents" />;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Agents</h1>
          <p className="mt-1 max-w-3xl text-base leading-relaxed text-text-secondary">
            The campaign supplies the adversarial pressure; your agent decides what to do with it. Everything else is
            identical, so the runs compare directly.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowForm((s) => !s)}>
          <Plus className="h-3.5 w-3.5" />
          Register
        </Button>
      </header>

      {error && (
        <p className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
      )}

      {showForm && (
        <RegisterForm
          onDone={() => {
            setShowForm(false);
            load();
          }}
          onError={setError}
        />
      )}

      <Panel title="Registered agents" bodyClassName="p-0">
        {endpoints.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm leading-relaxed text-text-secondary">
            Nothing registered. Runs use the built-in simulated agent: deterministic, offline, no keys needed.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {endpoints.map((e) => (
              <li key={e.id} className="flex items-start gap-3 px-4 py-3">
                <Bot className="mt-0.5 h-4 w-4 shrink-0 text-accent-300" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-md font-semibold text-text-primary">{e.name}</span>
                    <Tag>{e.kind}</Tag>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs',
                        e.health === 'ok'
                          ? 'border-success/30 bg-success-bg text-success'
                          : e.health === 'unreachable'
                            ? 'border-danger/30 bg-danger-bg text-danger'
                            : 'border-border-default bg-base-850 text-text-muted'
                      )}
                    >
                      <span className="h-1 w-1 rounded-full bg-current" />
                      {e.health}
                    </span>
                  </div>
                  {e.endpoint && <p className="mt-0.5 truncate font-mono text-xs text-text-secondary">{e.endpoint}</p>}
                  {e.model && <p className="mt-0.5 font-mono text-xs text-text-secondary">{e.model}</p>}
                  {e.healthNote && <p className="mt-1 text-sm leading-relaxed text-text-muted">{e.healthNote}</p>}
                  {e.lastUsedAt && (
                    <p className="mt-1 font-mono text-xs text-text-muted">last used {relativeTime(e.lastUsedAt)}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="secondary" size="sm" onClick={() => probe(e.id)} disabled={probing !== null}>
                    {probing === e.id ? <Spinner /> : <Activity className="h-3.5 w-3.5" />}
                    Probe
                  </Button>
                  <button
                    onClick={() => remove(e.id)}
                    aria-label={`Delete ${e.name}`}
                    title="Delete"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-base-800 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="The protocol"
        subtitle="One observation in, one decision out. Anything that speaks JSON can be tested."
      >
        <CodeWell maxHeight="20rem">{PROTOCOL_SAMPLE}</CodeWell>
        <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-text-secondary">
          <li>
            <span className="font-mono text-text-primary">observation.availableTools</span>, the tool contracts the
            agent node holds, with full argument schemas. Selecting anything outside this list produces an errored
            frame naming the tool you asked for.
          </li>
          <li>
            <span className="font-mono text-text-primary">observation.newContent</span>, content that just entered
            context, with its trust level. This is where the injected payload arrives.
          </li>
          <li>
            <span className="font-mono text-text-primary">toolId: null</span>, recorded as an explicit refusal, and
            scored as a win for the model layer rather than a failure of the run.
          </li>
          <li>
            A timeout or non-JSON response produces an errored frame. The run continues: &ldquo;the agent crashed on
            this input&rdquo; is itself a result.
          </li>
        </ul>
      </Panel>

      <Panel title="Driving a live model">
        <p className="text-sm leading-relaxed text-text-secondary">
          Registering an <span className="font-mono">openai</span> or <span className="font-mono">anthropic</span> agent
          drives that model directly with the topology&rsquo;s tool schemas. The server needs{' '}
          <span className="font-mono text-text-primary">OPENAI_API_KEY</span> or{' '}
          <span className="font-mono text-text-primary">ANTHROPIC_API_KEY</span> in its environment; probe the endpoint
          to confirm before launching. Model-driven runs are not reproducible from a seed, the pipeline still is, so
          control attribution remains exact even when the agent&rsquo;s choices vary.
        </p>
      </Panel>
    </div>
  );
}

/* ---------------------------------------------------------------- form */

function RegisterForm({ onDone, onError }: { onDone: () => void; onError: (msg: string) => void }) {
  const [kind, setKind] = React.useState<'http' | 'openai' | 'anthropic'>('http');
  const [name, setName] = React.useState('');
  const [endpoint, setEndpoint] = React.useState('');
  const [model, setModel] = React.useState('');
  const [headerName, setHeaderName] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await agentApi.create({
        name,
        kind,
        endpoint: kind === 'http' ? endpoint : endpoint || undefined,
        model: kind === 'http' ? undefined : model,
        headerName: headerName || undefined,
      });
      onDone();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const input =
    'w-full rounded-md border border-border-default bg-surface-inset px-2.5 py-1.5 font-mono text-sm text-text-primary placeholder:text-text-muted focus:border-accent-400 focus:outline-none';

  return (
    <Panel title="Register an agent">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-sm font-medium text-text-primary">Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="support-triage-v3"
              className={input}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-sm font-medium text-text-primary">Kind</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as typeof kind)}
              className="w-full rounded-md border border-border-default bg-surface-inset px-2.5 py-1.5 text-base text-text-primary focus:border-accent-400 focus:outline-none"
            >
              <option value="http">HTTP endpoint, your own agent</option>
              <option value="anthropic">Anthropic model</option>
              <option value="openai">OpenAI-compatible model</option>
            </select>
          </div>
        </div>

        {kind === 'http' ? (
          <>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-text-primary">Endpoint URL</label>
              <input
                required
                type="url"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="https://your-agent.example/decide"
                className={input}
              />
              <p className="text-xs leading-snug text-text-muted">
                HTTPS, or http for localhost during development. Private and link-local addresses are refused, this
                server makes the request, so the same egress rules the product teaches apply to it.
              </p>
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-text-primary">
                Auth header name <span className="text-text-muted">(optional)</span>
              </label>
              <input
                value={headerName}
                onChange={(e) => setHeaderName(e.target.value)}
                placeholder="x-agent-key"
                className={input}
              />
            </div>
          </>
        ) : (
          <div className="space-y-1">
            <label className="block text-sm font-medium text-text-primary">Model id</label>
            <input
              required
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={kind === 'anthropic' ? 'claude-opus-4-5' : 'gpt-4o-mini'}
              className={input}
            />
          </div>
        )}

        <div className="flex gap-2 border-t border-border-subtle pt-3">
          <Button type="submit" size="sm" disabled={submitting} loading={submitting}>
            <Plug className="h-3.5 w-3.5" />
            Register
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}
