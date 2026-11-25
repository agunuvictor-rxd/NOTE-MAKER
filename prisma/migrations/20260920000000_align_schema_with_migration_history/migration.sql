-- Corrective migration: brings the migration history in line with the locked
-- schema.prisma. The schema (and the dev database, synced via `prisma db push`)
-- already contain these objects; the recorded migration history never did.
-- Idempotent statements make this safe to apply on both fresh and pushed DBs.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'JobLogStatus') THEN
    CREATE TYPE "JobLogStatus" AS ENUM ('ENQUEUED', 'STARTED', 'COMPLETED', 'FAILED');
  END IF;
END $$;

ALTER TYPE "DocStatus" ADD VALUE IF NOT EXISTS 'UPLOADED';
ALTER TYPE "DocStatus" ADD VALUE IF NOT EXISTS 'TRANSCRIBING';

ALTER TABLE "Page" ADD COLUMN IF NOT EXISTS "errorMessage" TEXT;

CREATE TABLE IF NOT EXISTS "JobLog" (
    "id" TEXT NOT NULL,
    "jobName" TEXT NOT NULL,
    "pageId" TEXT,
    "documentId" TEXT,
    "userId" TEXT,
    "status" "JobLogStatus" NOT NULL DEFAULT 'ENQUEUED',
    "modelVersion" TEXT,
    "errorMessage" TEXT,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "JobLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "JobLog_pageId_idx" ON "JobLog"("pageId");
CREATE INDEX IF NOT EXISTS "JobLog_documentId_idx" ON "JobLog"("documentId");
CREATE INDEX IF NOT EXISTS "JobLog_userId_idx" ON "JobLog"("userId");
CREATE INDEX IF NOT EXISTS "JobLog_createdAt_idx" ON "JobLog"("createdAt");