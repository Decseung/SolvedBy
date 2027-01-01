-- 이 항목이 생기기 전에 보낸 오퍼는 null로 남는다.
ALTER TABLE "Offer"
  ADD COLUMN "firstTasks" TEXT,
  ADD COLUMN "onboarding" TEXT,
  ADD COLUMN "nextSteps" TEXT,
  ADD COLUMN "team" TEXT,
  ADD COLUMN "preferenceOpenedAt" TIMESTAMP(3);

CREATE TABLE "JobPreference" (
    "candidateId" UUID NOT NULL,
    "employmentTypes" "EmploymentType"[],
    "regions" TEXT[],
    "salaryPeriod" "SalaryPeriod",
    "salaryMin" INTEGER,
    "startFrom" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobPreference_pkey" PRIMARY KEY ("candidateId")
);

ALTER TABLE "JobPreference" ADD CONSTRAINT "JobPreference_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
