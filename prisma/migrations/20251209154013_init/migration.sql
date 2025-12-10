-- CreateTable
CREATE TABLE "Organization" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "pipedriveId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" INTEGER,
    "addTime" DATETIME,
    "updateTime" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Contact" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "pipedriveId" INTEGER NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "orgId" INTEGER,
    "ownerId" INTEGER,
    "addTime" DATETIME,
    "updateTime" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Contact_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Deal" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "pipedriveId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "value" REAL,
    "currency" TEXT,
    "status" TEXT,
    "orgId" INTEGER,
    "personId" INTEGER,
    "ownerId" INTEGER,
    "pipelineId" INTEGER,
    "stageId" INTEGER,
    "addTime" DATETIME,
    "updateTime" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Deal_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Deal_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Contact" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WebhookEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "eventAction" TEXT NOT NULL,
    "eventObject" TEXT NOT NULL,
    "pipedriveEventId" INTEGER,
    "payload" TEXT NOT NULL,
    "signatureValid" BOOLEAN,
    "rawHeaders" TEXT,
    "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_pipedriveId_key" ON "Organization"("pipedriveId");

-- CreateIndex
CREATE UNIQUE INDEX "Contact_pipedriveId_key" ON "Contact"("pipedriveId");

-- CreateIndex
CREATE UNIQUE INDEX "Deal_pipedriveId_key" ON "Deal"("pipedriveId");
