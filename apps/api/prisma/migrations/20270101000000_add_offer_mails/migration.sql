CREATE TYPE "OfferMailType" AS ENUM ('RECEIVED', 'REMINDER', 'ANSWERED');

CREATE TYPE "MailStatus" AS ENUM ('PENDING', 'SENT', 'SKIPPED', 'FAILED');

CREATE TABLE "OfferMail" (
    "id" UUID NOT NULL,
    "offerId" UUID NOT NULL,
    "type" "OfferMailType" NOT NULL,
    "status" "MailStatus" NOT NULL DEFAULT 'PENDING',
    "sendAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "lastError" TEXT,

    CONSTRAINT "OfferMail_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OfferMail_status_sendAt_idx" ON "OfferMail"("status", "sendAt");

CREATE UNIQUE INDEX "OfferMail_offerId_type_key" ON "OfferMail"("offerId", "type");

ALTER TABLE "OfferMail" ADD CONSTRAINT "OfferMail_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
