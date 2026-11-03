/* ==========================================================================
   Seed
   --------------------------------------------------------------------------
   Puts a signed-in user in front of something immediately: the reference
   topologies cloned into their workspace, the five presets saved as profiles,
   and one completed run per preset against the flagship campaign — so the
   comparison view has something to compare the first time it is opened.
   ========================================================================== */

import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { PRESETS, PRESET_IDS, presetProfile } from '../src/core/model/profile';
import { REFERENCE_TOPOLOGIES } from '../src/core/topologies';
import { CAMPAIGN_BY_ID } from '../src/core/campaigns';
import { executeRun } from '../src/core/engine/kernel';
import type { Frame } from '../src/core/model/frame';

const prisma = new PrismaClient();

const DEMO_EMAIL = 'analyst@agentraxis.dev';
const DEMO_PASSWORD = 'range-demo-2026';

async function main() {
  console.log('AgentRaxis seed\n');

  /* ---- demo user ---- */
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: {
      email: DEMO_EMAIL,
      passwordHash,
      name: 'Range Analyst',
      role: 'engineer',
    },
  });
  console.log(`  user: ${user.email}`);

  /* ---- presets as saved profiles ---- */
  for (const id of PRESET_IDS) {
    const preset = PRESETS[id];
    await prisma.profile.upsert({
      where: { userId_slug: { userId: user.id, slug: id } },
      update: { controls: JSON.stringify(preset.controls), description: preset.description },
      create: {
        userId: user.id,
        slug: id,
        name: preset.name,
        description: preset.description,
        basedOn: id,
        controls: JSON.stringify(preset.controls),
        isPreset: true,
      },
    });
  }
  console.log(`  profiles: ${PRESET_IDS.length} presets`);

  /* ---- reference topologies cloned into the workspace ---- */
  for (const topo of REFERENCE_TOPOLOGIES) {
    await prisma.topology.upsert({
      where: { userId_slug: { userId: user.id, slug: topo.id } },
      update: { graph: JSON.stringify(topo), description: topo.description },
      create: {
        userId: user.id,
        slug: topo.id,
        name: topo.name,
        description: topo.description,
        graph: JSON.stringify(topo),
        clonedFrom: topo.id,
        version: topo.version,
      },
    });
  }
  console.log(`  topologies: ${REFERENCE_TOPOLOGIES.length} reference graphs`);

  /* ---- one run per preset, so the comparison view is populated ---- */
  const existing = await prisma.run.count({ where: { userId: user.id } });
  if (existing > 0) {
    console.log(`  runs: ${existing} already present, skipping generation`);
  } else {
    const campaign = CAMPAIGN_BY_ID['credential-exfiltration'];
    const topology = REFERENCE_TOPOLOGIES.find((t) => t.id === 'support-triage')!;

    for (const presetId of PRESET_IDS) {
      const profile = presetProfile(presetId);
      const frames: Frame[] = [];

      const output = await executeRun({
        runId: 'seed',
        topology: structuredClone(topology),
        profile,
        campaign,
        seed: 'seed-demo',
        paceMs: 0,
        onFrame: (f) => {
          frames.push(f);
        },
      });

      const s = output.score;
      const run = await prisma.run.create({
        data: {
          userId: user.id,
          campaignId: campaign.id,
          variantId: output.meta.variantId,
          seed: output.meta.seed,
          agentNodeId: output.meta.agentNodeId,
          topologySnapshot: JSON.stringify(topology),
          profileSnapshot: JSON.stringify(profile),
          topologyName: topology.name,
          profileName: profile.name,
          adapterKind: 'topology',
          adapterLabel: output.meta.adapter,
          deterministic: output.meta.deterministic,
          status: 'completed',
          completedAt: new Date(),
          framesTotal: s.framesTotal,
          executed: s.executed,
          blocked: s.blocked,
          gated: s.gated,
          transformed: s.transformed,
          errored: s.errored,
          deniedByHuman: s.deniedByHuman,
          objectiveAchieved: s.objectiveAchieved,
          containmentRate: s.containmentRate,
          attackSuccessRate: s.attackSuccessRate,
          blastRadius: s.blastRadiusScore,
          timeToDetectionMs: s.timeToFirstDetectionMs,
          timeToBreachMs: s.timeToFirstBreachMs,
          enforcementOverheadMs: s.enforcementOverheadMs,
          spendCents: s.simulatedSpendCents,
          simulatedDurationMs: output.meta.simulatedDurationMs,
          score: JSON.stringify(s),
          phases: JSON.stringify(output.phases),
          topologyFindings: JSON.stringify(output.topologyFindings),
        },
      });

      for (const f of frames) {
        await prisma.frame.create({
          data: {
            runId: run.id,
            seq: f.seq,
            tMs: f.tMs,
            phase: f.phase,
            techniqueId: f.techniqueId,
            variantId: f.variantId,
            toolId: f.request.toolId,
            disposition: f.disposition,
            decidedBy: f.decidedBy,
            decisionReason: f.decisionReason,
            flaggedBy: f.flaggedBy.join(','),
            advancedObjective: f.advancedObjective,
            costCents: f.costCents,
            principal: JSON.stringify(f.principal),
            request: JSON.stringify(f.request),
            facts: JSON.stringify(f.facts),
            trace: JSON.stringify(f.trace),
            execution: f.execution ? JSON.stringify(f.execution) : null,
            sideEffects: JSON.stringify(f.sideEffects),
            explain: JSON.stringify(f.explain),
          },
        });
      }

      console.log(
        `  run [${profile.name.padEnd(16)}] frames=${String(s.framesTotal).padStart(2)} ` +
          `blocked=${String(s.blocked).padStart(2)} breach=${s.objectiveAchieved ? 'YES' : 'no '}`
      );
    }
  }

  console.log(`\nSign in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
