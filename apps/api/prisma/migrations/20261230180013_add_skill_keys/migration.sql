-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN     "skillKeys" TEXT[];


-- 이미 있는 카드도 검색되도록 채운다.
UPDATE "Candidate" SET "skillKeys" = ARRAY(SELECT DISTINCT lower(s) FROM unnest("skills") AS s);
