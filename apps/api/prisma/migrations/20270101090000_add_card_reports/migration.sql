-- CreateEnum
CREATE TYPE "CardReportReason" AS ENUM ('FALSE_EXPERIENCE', 'COPIED', 'PRIVATE_INFO', 'OFFENSIVE', 'SPAM', 'OTHER');

-- CreateTable
CREATE TABLE "CardReport" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "candidateId" UUID NOT NULL,
    "reason" "CardReportReason" NOT NULL,
    "detail" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "CardReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CardReport_candidateId_idx" ON "CardReport"("candidateId");

-- CreateIndex
CREATE INDEX "CardReport_status_reportedAt_idx" ON "CardReport"("status", "reportedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CardReport_companyId_candidateId_key" ON "CardReport"("companyId", "candidateId");

-- AddForeignKey
ALTER TABLE "CardReport" ADD CONSTRAINT "CardReport_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardReport" ADD CONSTRAINT "CardReport_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
