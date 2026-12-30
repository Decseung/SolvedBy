-- CreateEnum
CREATE TYPE "JobRole" AS ENUM ('FRONTEND', 'BACKEND', 'FULLSTACK', 'MOBILE', 'DATA');

-- CreateTable
CREATE TABLE "Candidate" (
    "id" UUID NOT NULL,
    "displayName" TEXT NOT NULL,
    "jobRole" "JobRole" NOT NULL,
    "headline" TEXT NOT NULL,
    "skills" TEXT[],
    "contactEmail" TEXT NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Candidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProblemCase" (
    "id" UUID NOT NULL,
    "candidateId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "problem" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "myRole" TEXT NOT NULL,
    "evidenceUrl" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProblemCase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Candidate_isPublished_createdAt_idx" ON "Candidate"("isPublished", "createdAt");

-- CreateIndex
CREATE INDEX "ProblemCase_candidateId_position_idx" ON "ProblemCase"("candidateId", "position");

-- AddForeignKey
ALTER TABLE "ProblemCase" ADD CONSTRAINT "ProblemCase_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
