ALTER TABLE "CoffeeChat"
  ADD COLUMN "candidateRemindAt" TIMESTAMP(3),
  ADD COLUMN "companyRemindAt" TIMESTAMP(3);

-- 이미 정해 둔 약속도 하루 넘게 남았으면 알린다.
UPDATE "CoffeeChat"
SET "candidateRemindAt" = "pickedAt" - INTERVAL '1 day',
    "companyRemindAt" = "pickedAt" - INTERVAL '1 day'
WHERE "status" = 'ACCEPTED'
  AND "pickedAt" > (now() AT TIME ZONE 'UTC') + INTERVAL '1 day';

CREATE INDEX "CoffeeChat_candidateRemindAt_idx" ON "CoffeeChat"("candidateRemindAt");
CREATE INDEX "CoffeeChat_companyRemindAt_idx" ON "CoffeeChat"("companyRemindAt");
