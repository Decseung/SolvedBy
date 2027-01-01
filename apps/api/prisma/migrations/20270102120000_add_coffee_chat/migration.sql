CREATE TYPE "CoffeeChatMode" AS ENUM ('ONLINE', 'IN_PERSON');
CREATE TYPE "CoffeeChatStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELED');

CREATE TABLE "CoffeeChat" (
    "id" UUID NOT NULL,
    "offerId" UUID NOT NULL,
    "requester" "UserRole" NOT NULL,
    "mode" "CoffeeChatMode" NOT NULL,
    "place" TEXT,
    "slots" TIMESTAMP(3)[],
    "status" "CoffeeChatStatus" NOT NULL DEFAULT 'PENDING',
    "pickedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoffeeChat_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CoffeeChat_offerId_createdAt_idx" ON "CoffeeChat"("offerId", "createdAt");

ALTER TABLE "CoffeeChat" ADD CONSTRAINT "CoffeeChat_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
