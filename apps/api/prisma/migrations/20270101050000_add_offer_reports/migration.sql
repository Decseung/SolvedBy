-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('FAKE_COMPANY', 'FALSE_TERMS', 'ASKS_MONEY_OR_ID', 'OFFENSIVE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- CreateTable
CREATE TABLE "OfferReport" (
    "id" UUID NOT NULL,
    "offerId" UUID NOT NULL,
    "reason" "ReportReason" NOT NULL,
    "detail" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "OfferReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OfferReport_offerId_key" ON "OfferReport"("offerId");

-- CreateIndex
CREATE INDEX "OfferReport_status_reportedAt_idx" ON "OfferReport"("status", "reportedAt");

-- AddForeignKey
ALTER TABLE "OfferReport" ADD CONSTRAINT "OfferReport_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
