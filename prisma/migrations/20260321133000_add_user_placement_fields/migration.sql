-- AlterTable
ALTER TABLE "users"
ADD COLUMN "placementLabel" TEXT NOT NULL DEFAULT 'Complete beginner',
ADD COLUMN "placementLevel" INTEGER NOT NULL DEFAULT 25;
