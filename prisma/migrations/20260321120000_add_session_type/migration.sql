-- CreateEnum
CREATE TYPE "SessionType" AS ENUM ('MAGIC_LINK', 'AUTH');

-- AlterTable
ALTER TABLE "sessions"
ADD COLUMN "type" "SessionType" NOT NULL DEFAULT 'AUTH';

-- Backfill existing short-lived sessions as magic-link sessions
UPDATE "sessions"
SET "type" = 'MAGIC_LINK'
WHERE "expiresAt" <= "createdAt" + INTERVAL '15 minutes';
