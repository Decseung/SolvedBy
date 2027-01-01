ALTER TABLE "Offer"
  ADD COLUMN "messageCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lastMessageAt" TIMESTAMP(3),
  ADD COLUMN "candidateReadNumber" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "companyReadNumber" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "candidateMailedNumber" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "companyMailedNumber" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "chatClosedBy" "UserRole";

CREATE INDEX "Offer_lastMessageAt_idx" ON "Offer"("lastMessageAt");

CREATE TABLE "ChatMessage" (
    "offerId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "sender" "UserRole" NOT NULL,
    "text" TEXT NOT NULL,
    "clientId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("offerId","number")
);

CREATE UNIQUE INDEX "ChatMessage_offerId_clientId_key" ON "ChatMessage"("offerId", "clientId");

ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
