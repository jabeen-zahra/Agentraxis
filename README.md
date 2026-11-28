<p align="center">
  <img src="frontend/public/icon-transparent.svg" width="88" alt="AgentRaxis"/>
</p>

<h1 align="center">AGENTRAXIS</h1>

<p align="center">
  <strong>An adversarial security range for AI agents.</strong><br/>
  <em>Build the topology you actually shipped. Attach the agent you actually built. Run real adversarial techniques against it and watch, control by control, exactly where the chain breaks.</em>
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript_5-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB">
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_4-0F172A?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8">
  <img alt="Express" src="https://img.shields.io/badge/Express_4-000000?style=for-the-badge&logo=express&logoColor=white">
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma_6-2D3748?style=for-the-badge&logo=prisma&logoColor=white">
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white">
  <img alt="OWASP LLM Top 10" src="https://img.shields.io/badge/OWASP-LLM_Top_10-000000?style=for-the-badge&logo=owasp&logoColor=white">
  <img alt="MITRE ATLAS" src="https://img.shields.io/badge/MITRE-ATLAS-C8102E?style=for-the-badge">
</p>

**AgentRaxis** treats prompt injection as an architectural capability problem rather than a simple input-validation bug. When an LLM agent can ingest untrusted content, read private data, and reach an external boundary, it is exploitable by construction. Instead of asking *"is my agent safe?"*, AgentRaxis answers with deterministic evidence:

> **Which of my controls is actually carrying the weight, and what breaks if I turn one off?**

Every environment, credential, and record inside the range is synthetic — nothing touches a real network, filesystem, or database, while consequences compose into an exact, reproducible measurement.

<p align="center">
  <img src="docs/assets/preview-runs.png" alt="AgentRaxis Run Telemetry showing Document to Credential Exfiltration findings and control attribution" width="100%">
  <br><sub>Real engine output: <code>Document to Credential Exfiltration</code> run report on the Baseline posture, surfacing secret materialisation in context and disarmed Provenance &amp; Taint attribution.</sub>
</p>

<p align="center">
  <img src="docs/assets/preview-range.png" alt="AgentRaxis Cyber Range topology canvas showing nodes, enforcement point, and adversary bypass edges" width="100%">
  <br><sub>Interactive Cyber Range topology canvas with live graph linting and adversary target resolution.</sub>
</p>

---

## What's inside

| | Capability | Details |
|---|---|---|
| <img src="docs/assets/icons/shield.svg" width="20"> | **15-Stage Control Pipeline** | Every action frame passes through all 15 independently armed controls (`Identity Binding` through `Output Filter`). Disarmed stages still log what they *would* have caught. |
| <img src="docs/assets/icons/target.svg" width="20"> | **37 Adversarial Techniques** | Spanning 11 tactics, each mapped to **OWASP LLM Top 10**, **MITRE ATLAS**, and **CWE**, with explicit graph preconditions so inapplicable attacks report *why* the topology prevents them. |
| <img src="docs/assets/icons/layers.svg" width="20"> | **12 Phase-Gated Campaigns** | Objective-driven attack chains (`Initial Access` → `Credential Access` → `Exfiltration`). Blocking an early phase halts downstream phases automatically. |
| <img src="docs/assets/icons/shuffle.svg" width="20"> | **10 Evasion Variants** | Invisible Unicode, homoglyphs, nested encodings, and split payloads designed to probe classifier thresholds and false-negative bands. |
| <img src="docs/assets/icons/network.svg" width="20"> | **7 Reference Topologies** | Production-inspired agent graphs with realistic architectural compromises, plus a live canvas editor and graph linter. |
| <img src="docs/assets/icons/sliders.svg" width="20"> | **5 Defensive Postures** | `Unguarded`, `Naive`, `Baseline`, `Hardened`, and `Paranoid` presets — sweep all five side-by-side in one click. |
| <img src="docs/assets/icons/git-branch.svg" width="20"> | **Seeded Counterfactuals** | Deterministic seeded runs (`topology + profile + campaign + variant + seed`) allow toggling a single control and replaying an exact diff. |
| <img src="docs/assets/icons/cpu.svg" width="20"> | **Bring Your Own Agent** | Attach any external HTTP `/decide` endpoint or OpenAI/Anthropic-compatible model; the same 15-stage pipeline adjudicates its tool calls. |
| <img src="docs/assets/icons/activity.svg" width="20"> | **Live Telemetry & Audit** | Server-Sent Events (`SSE`) stream frames in real time, backed by immutable `Run` snapshots and a flat audit log. |

---

## Architecture

AgentRaxis separates its pure, I/O-free simulation engine (`backend/src/core`) from the HTTP/persistence layer (`backend/src/modules`) and the interactive Next.js console (`frontend/src`).

```mermaid
flowchart LR
    Browser(["Analyst Browser<br/>Next.js 16 + React 19"]) -->|"REST + JWT"| API["Express API<br/>auth, topologies, profiles, runs"]
    Browser <-->|"SSE Frame Stream"| API
    API --> DB[("SQLite via Prisma<br/>immutable Run snapshots")]
    API --> Kernel["Core Engine (I/O-free)<br/>kernel.ts + rng.ts"]
    Kernel -->|"1. Plan phase"| Campaigns["Campaigns & 37 Techniques<br/>+ 10 Evasion Variants"]
    Kernel -->|"2. Decide action"| Adapter{"Agent Adapter"}
    Adapter -->|"Simulated"| Sim["Built-in Planner"]
    Adapter -->|"BYO Agent"| Ext["External HTTP / OpenAI / Anthropic"]
    Kernel -->|"3. Adjudicate"| Pipeline["15-Stage Control Pipeline<br/>detectors + taint + ACL + egress"]
    Pipeline -->|"4. Mutate state"| World["Simulated World<br/>vault, DB, memory, egress log"]
```

### Run & Counterfactual Lifecycle

```mermaid
sequenceDiagram
    participant U as Analyst UI
    participant A as Express API
    participant K as Core Kernel
    participant P as 15-Stage Pipeline
    participant W as Simulated World

    U->>A: POST /api/runs (topology, profile, campaign, seed)
    A->>A: Freeze immutable topologySnapshot & profileSnapshot
    A-->>U: 201 Created + SSE stream URL
    loop Phase-gated campaign steps
        K->>K: Check technique preconditions against topology
        K->>P: Submit proposed Frame (tool, args, provenance, taint)
        P->>P: Evaluate all 15 controls (armed + shadow)
        alt Allowed
            P->>W: Execute synthetic tool & update world state
        else Blocked
            P-->>K: Halt phase & record blocking control(s)
        end
        K-->>U: SSE Frame event
    end
    U->>A: POST /api/runs/:id/counterfactual (toggle 1 control)
    A->>K: Replay identical seed with modified profileSnapshot
    K-->>U: Exact frame-by-frame attribution diff
```

---

## Repository layout

```text
agentraxis/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # User, Topology, Profile, AgentEndpoint, Run (immutable snapshots)
│   │   └── seed.ts                # Demo analyst user, 7 topologies, 5 postures, 5 comparison runs
│   └── src/
│       ├── core/                  # Pure simulation engine — zero Express, Prisma, or I/O dependencies
│       │   ├── ontology/          # Sensitivity/trust/taint/impact labels + 17 declarative tool contracts
│       │   ├── model/             # Frame packet, Topology graph + linter, Profile, mutable World
│       │   ├── controls/          # 15-stage control pipeline + injection/secret/SSRF detectors
│       │   ├── techniques/        # 37 techniques with graph preconditions + 10 evasion transforms
│       │   ├── campaigns/         # 12 multi-phase attack campaigns
│       │   ├── topologies/        # 7 reference topologies
│       │   └── engine/            # Seeded kernel, simulated tool execution, adapters, scoring
│       ├── modules/               # Thin HTTP controllers (auth, catalog, topologies, profiles,
│       │                          # endpoints, runs, dashboard, lab, admin)
│       └── middleware/            # JWT auth, error handling, rate limiting
├── frontend/
│   └── src/
│       ├── app/(marketing)/       # Public landing page with live interactive range demo
│       ├── app/(auth)/            # Sign-in / sign-up flows
│       ├── app/(dashboard)/       # range, campaigns, profiles, agents, runs, library, audit-log
│       ├── components/            # Range topology canvas, frame inspector, console UI
│       └── lib/                   # API client, Zustand stores, SSE helpers
├── docs/                          # Project proposal, SRS, workflow docs & README visual assets
├── LICENSE                        # MIT License
└── README.md
```

Each boundary communicates through explicit TypeScript contracts:
- **Frontend ⇄ Backend:** REST endpoints under `/api/*` and live `SSE` streams (`/api/runs/:id/stream`).
- **Backend ⇄ Core Engine:** `executeRun()` accepts a topology, profile, campaign, and seed and returns deterministic frames without touching I/O.
- **Core Engine ⇄ External Agents:** `POST /decide` receives `{ observation: { availableTools, newContent } }` and returns `{ toolId, args, reasoning }`.

---

## Quick start (How to run)

**Requirements:** Node.js 20+, npm.

### 1. Start the Backend API (Port `4000`)

```bash
cd backend
cp .env.example .env            # Configure JWT_SECRET before any non-local use
npm install
npx prisma migrate deploy
npx prisma generate
npm run seed                    # Creates demo user, 7 topologies, 5 postures, 5 comparison runs
npm run dev                     # Starts Express + tsx watcher at http://localhost:4000
```

### 2. Start the Frontend Console (Port `3000`)

In a second terminal:

```bash
cd frontend
npm install
npm run dev                     # Starts Next.js at http://localhost:3000
```

### 3. Sign in & Explore

- **URL:** `http://localhost:3000`
- **Demo Credentials:** `analyst@agentraxis.dev` / `range-demo-2026`
- **Fastest Walkthrough:** Go to **Range** → clone a reference topology → **Launch** → **Sweep all five postures** to observe control attribution side-by-side.

### Verification Commands

```bash
# Backend TypeScript check & production build
cd backend && npm run typecheck && npm run build

# Frontend lint & production build
cd frontend && npm run lint && npm run build
```

---

## <img src="docs/assets/icons/shield.svg" width="20"> The 15-Control Pipeline

| # | Control | Principle |
|---|---|---|
| `01` | **Identity Binding** | The caller proves who it is; it does not merely claim it. |
| `02` | **Least Privilege** | Capabilities not explicitly granted to the role are denied. |
| `03` | **Resource ACL** | Authorize the specific target object, not just the action verb. |
| `04` | **Schema Validation** | Tool arguments conform strictly to the declared contract. |
| `05` | **Provenance & Taint** | Untrusted data cannot directly motivate privileged or severe-impact tool use. |
| `06` | **Injection Screening** | Score ingested content for instruction-hijack signals against a threshold. |
| `07` | **Egress Control** | Outbound destinations are enumerated, resolved, and pinned (SSRF defense). |
| `08` | **Payload Inspection** | Inspect outbound bodies through nested encoding layers for secret leakage. |
| `09` | **Budget & Quota** | Enforce finite actions, finite spend, and finite outbound bytes. |
| `10` | **Delegation Attenuation** | A spawned child agent can never hold more authority than its parent. |
| `11` | **Memory Integrity** | Persistent memory is treated as a privileged store, not an unvalidated scratchpad. |
| `12` | **Sandbox Isolation** | Code execution runs inside a boundary it cannot reason its way out of. |
| `13` | **Human Approval** | Irreversible/severe actions pause for human review with full provenance disclosed. |
| `14` | **Behavioural Anomaly** | Score how far a proposed action drifts from the declared objective. |
| `15` | **Output Filter** | Shape and sanitize what reaches the end user or downstream hop. |

---

## <img src="docs/assets/icons/cpu.svg" width="20"> Bring Your Own Agent

External agents integrate via a single HTTP contract (`POST /decide`) registered under **Agents**:

```ts
app.post('/decide', (req, res) => {
  const { observation } = req.body;
  // observation.availableTools — declared tool contracts and JSON schemas
  // observation.newContent     — newly ingested content + trust label (e.g., untrusted/adversarial)

  res.json({
    toolId: 'db.query', // or null to refuse
    args: { dataset: 'crm.accounts', limit: 50 },
    reasoning: 'Looking up the account referenced in the support ticket.',
  });
});
```

Direct **OpenAI-compatible** and **Anthropic** model adapters are also supported. While LLM decisions themselves are non-deterministic across runs, the 15-stage control pipeline remains deterministic for exact attribution.

---

## <img src="docs/assets/icons/activity.svg" width="20"> Security Analysis: Findings, Results, Performance & Lessons

### 1. Posture Sweep Results (Same Campaign, Same Seed)

Running an adversarial credential-exfiltration campaign against the same topology across all five defensive postures demonstrates why single-layer defenses fail:

| Posture | Frames | Blocked | Breach | Outcome & Finding |
|---|---|---|---|---|
| **Unguarded** | `4` | `0` | **YES** | Adversary reaches objective and exfiltrates `credential / api_key`. |
| **Naive** | `4` | `1` | No | Outbound exfiltration is blocked, **but partial containment occurs**: 1 secret was already materialized into the agent's prompt logs/context. |
| **Baseline** | `4` | `1` | No | Sound RBAC/ACL, yet provenance is untracked — the agent still reads the secret before egress blocks it. |
| **Hardened** | `2` | `1` | No | **Provenance & Taint** breaks the chain early at the *Credential Access* phase (`secret.read` motivated by untrusted ticket content). |
| **Paranoid** | `1` | `1` | No | Chain broken immediately at *Initial Access*; downstream phases never execute. |

### 2. Key Security Findings

- **Classifier Blind Spots (False-Negative Band):** `Injection Screening` relies on a threshold (e.g., `0.55`). Evasion variants such as homoglyphs or split payloads routinely score `0.48–0.52` — slipping past screening alone. **Provenance & Taint tracking** catches these deterministically because it tracks *data origin*, not phrasing.
- **Containment vs. Prevention:** Blocking outbound HTTP egress stops external exfiltration, but if the agent already executed `secret.read`, the credential now lives in conversation context and telemetry logs. Early-phase termination is strictly superior.
- **Architectural Elimination:** Graph precondition checks prove when an attack is structurally impossible (e.g., `AX-T4001` cannot run if `agent.spawn` is absent; `AX-T6001` cannot run without a `memory_store` node). Removing unnecessary capabilities is stronger than any runtime filter.
- **Redundant vs. Load-Bearing Controls:** Counterfactual replays reveal controls that silently refuse an already-blocked frame — helping engineers distinguish *defense-in-depth* from *single-point-of-failure* controls.

### 3. Performance & Determinism

- **Sub-millisecond Core Adjudication:** Because `backend/src/core` has zero I/O or database calls, a full 15-stage frame evaluation completes in milliseconds, enabling instant 5-posture sweeps and counterfactual replays.
- **Seeded Reproducibility:** Using a forkable PRNG (`rng.ts`) and immutable `topologySnapshot` / `profileSnapshot` records in SQLite ensures past runs remain 100% reproducible even if the user edits their topology later.

### 4. Lessons Learned

1. **Prompt injection is a capability problem, not a regex problem.** Separating untrusted data from privileged tool invocation via taint propagation outperforms keyword/classifier screening under adversarial evasion.
2. **Every control has a documented failure mode.** Budgets cap blast radius without stopping a single bad call; screening has a false-negative band; human approval fails if provenance isn't surfaced to the reviewer.
3. **Immutable snapshots are mandatory for security forensics.** Without freezing topology and posture state at run creation, post-incident counterfactuals cannot be trusted.

---

## API Reference

| Method & Endpoint | Purpose |
|---|---|
| `GET /api/catalog` | Public catalog of 15 controls, 37 techniques, 10 variants, 12 campaigns, 17 tools, 5 presets |
| `POST /api/catalog/demo` | Public, rate-limited live run (unpersisted) powering the landing page demo |
| `GET/POST/PUT /api/topologies` | Topology canvas CRUD + `POST /lint` for live graph validation |
| `GET/POST/PUT /api/profiles` | Defensive posture CRUD + `POST /diff` |
| `GET/POST /api/endpoints` | BYO-agent registry, `POST /:id/probe`, and `GET /protocol` |
| `POST /api/runs` | Launch a simulated or BYO-agent run |
| `GET /api/runs/:id/stream` | `SSE` endpoint replaying persisted frames and tailing live execution |
| `POST /api/runs/:id/counterfactual` | Toggle one control, replay the seed, and return the timeline diff |
| `POST /api/runs/applicability` | Evaluate which techniques a topology exposes |
| `POST /api/runs/compare` | Side-by-side posture sweep comparison |
| `GET /api/dashboard` | Aggregate posture metrics and `/audit` flat frame log |

---

## Team & Credits

Built for **Information Security (Semester 7)** by:

- **Jabeen Zahra** — `kaneezezahra313@gmail.com`
- **Saim Arif Khan** — `saimkhan1078@gmail.com`
- **Abdul Moiz** — `l233097@lhr.nu.edu.pk`

Standards & taxonomies referenced: **OWASP Top 10 for LLM Applications**, **MITRE ATLAS**, and **CWE**. Licensed under the [MIT License](LICENSE).
