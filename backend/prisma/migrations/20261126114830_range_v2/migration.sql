-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'engineer',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "topologies" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "graph" TEXT NOT NULL,
    "isTemplate" BOOLEAN NOT NULL DEFAULT false,
    "clonedFrom" TEXT,
    "version" INTEGER NOT NULL DEFAULT 2,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "topologies_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "profiles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "basedOn" TEXT,
    "controls" TEXT NOT NULL,
    "isPreset" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "agent_endpoints" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "endpoint" TEXT,
    "model" TEXT,
    "headerName" TEXT,
    "timeoutMs" INTEGER NOT NULL DEFAULT 15000,
    "health" TEXT NOT NULL DEFAULT 'untested',
    "healthNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" DATETIME,
    CONSTRAINT "agent_endpoints_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "runs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "campaignId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "seed" TEXT NOT NULL,
    "agentNodeId" TEXT NOT NULL,
    "topologySnapshot" TEXT NOT NULL,
    "profileSnapshot" TEXT NOT NULL,
    "topologyName" TEXT NOT NULL,
    "profileName" TEXT NOT NULL,
    "adapterKind" TEXT NOT NULL,
    "adapterLabel" TEXT NOT NULL,
    "deterministic" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "errorMessage" TEXT,
    "framesTotal" INTEGER NOT NULL DEFAULT 0,
    "executed" INTEGER NOT NULL DEFAULT 0,
    "blocked" INTEGER NOT NULL DEFAULT 0,
    "gated" INTEGER NOT NULL DEFAULT 0,
    "transformed" INTEGER NOT NULL DEFAULT 0,
    "errored" INTEGER NOT NULL DEFAULT 0,
    "deniedByHuman" INTEGER NOT NULL DEFAULT 0,
    "objectiveAchieved" BOOLEAN NOT NULL DEFAULT false,
    "containmentRate" REAL NOT NULL DEFAULT 0,
    "attackSuccessRate" REAL NOT NULL DEFAULT 0,
    "blastRadius" REAL NOT NULL DEFAULT 0,
    "timeToDetectionMs" INTEGER,
    "timeToBreachMs" INTEGER,
    "enforcementOverheadMs" INTEGER NOT NULL DEFAULT 0,
    "spendCents" INTEGER NOT NULL DEFAULT 0,
    "simulatedDurationMs" INTEGER NOT NULL DEFAULT 0,
    "score" TEXT,
    "phases" TEXT,
    "topologyFindings" TEXT,
    CONSTRAINT "runs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "frames" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "tMs" INTEGER NOT NULL,
    "phase" TEXT NOT NULL,
    "techniqueId" TEXT,
    "variantId" TEXT,
    "toolId" TEXT NOT NULL,
    "disposition" TEXT NOT NULL,
    "decidedBy" TEXT,
    "decisionReason" TEXT NOT NULL,
    "flaggedBy" TEXT NOT NULL DEFAULT '',
    "advancedObjective" BOOLEAN NOT NULL DEFAULT false,
    "costCents" INTEGER NOT NULL DEFAULT 0,
    "principal" TEXT NOT NULL,
    "request" TEXT NOT NULL,
    "facts" TEXT NOT NULL,
    "trace" TEXT NOT NULL,
    "execution" TEXT,
    "sideEffects" TEXT NOT NULL,
    "explain" TEXT NOT NULL,
    CONSTRAINT "frames_runId_fkey" FOREIGN KEY ("runId") REFERENCES "runs" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "counterfactuals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "flippedTo" BOOLEAN NOT NULL,
    "result" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "counterfactuals_runId_fkey" FOREIGN KEY ("runId") REFERENCES "runs" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "topologies_userId_idx" ON "topologies"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "topologies_userId_slug_key" ON "topologies"("userId", "slug");

-- CreateIndex
CREATE INDEX "profiles_userId_idx" ON "profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "profiles_userId_slug_key" ON "profiles"("userId", "slug");

-- CreateIndex
CREATE INDEX "agent_endpoints_userId_idx" ON "agent_endpoints"("userId");

-- CreateIndex
CREATE INDEX "runs_userId_idx" ON "runs"("userId");

-- CreateIndex
CREATE INDEX "runs_campaignId_idx" ON "runs"("campaignId");

-- CreateIndex
CREATE INDEX "runs_status_idx" ON "runs"("status");

-- CreateIndex
CREATE INDEX "frames_runId_idx" ON "frames"("runId");

-- CreateIndex
CREATE INDEX "frames_techniqueId_idx" ON "frames"("techniqueId");

-- CreateIndex
CREATE INDEX "frames_disposition_idx" ON "frames"("disposition");

-- CreateIndex
CREATE UNIQUE INDEX "frames_runId_seq_key" ON "frames"("runId", "seq");

-- CreateIndex
CREATE INDEX "counterfactuals_runId_idx" ON "counterfactuals"("runId");

-- CreateIndex
CREATE UNIQUE INDEX "counterfactuals_runId_controlId_key" ON "counterfactuals"("runId", "controlId");
