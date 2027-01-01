-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('FULL_TIME', 'CONTRACT', 'INTERN', 'PART_TIME');

-- CreateEnum
CREATE TYPE "SalaryPeriod" AS ENUM ('YEAR', 'MONTH', 'HOUR');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "intro" TEXT,
ADD COLUMN     "location" TEXT,
ADD COLUMN     "website" TEXT;

-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "employmentType" "EmploymentType",
ADD COLUMN     "salaryMax" INTEGER,
ADD COLUMN     "salaryMin" INTEGER,
ADD COLUMN     "salaryPeriod" "SalaryPeriod",
ADD COLUMN     "workplace" TEXT;

