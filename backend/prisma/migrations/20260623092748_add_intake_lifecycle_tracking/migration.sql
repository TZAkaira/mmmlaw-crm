-- CreateEnum
CREATE TYPE "IntakeLifecycleEventType" AS ENUM ('INTAKE_SUBMITTED', 'ASSIGNED_TO_MANAGER', 'MANAGER_ACCEPTED', 'MANAGER_REJECTED', 'EMPLOYEE_ASSIGNED', 'CASE_CREATED', 'CASE_IN_PROGRESS', 'CASE_COMPLETED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "IntakeStatus" ADD VALUE 'IN_PROGRESS';
ALTER TYPE "IntakeStatus" ADD VALUE 'COMPLETED';

-- AlterTable
ALTER TABLE "IntakeRequest" ADD COLUMN     "submissionSnapshot" TEXT;

-- CreateTable
CREATE TABLE "IntakeLifecycleEvent" (
    "id" TEXT NOT NULL,
    "intakeRequestId" TEXT NOT NULL,
    "eventType" "IntakeLifecycleEventType" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "performedById" TEXT,
    "metadata" TEXT,

    CONSTRAINT "IntakeLifecycleEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IntakeLifecycleEvent_intakeRequestId_idx" ON "IntakeLifecycleEvent"("intakeRequestId");

-- CreateIndex
CREATE INDEX "IntakeLifecycleEvent_eventType_idx" ON "IntakeLifecycleEvent"("eventType");

-- CreateIndex
CREATE INDEX "IntakeLifecycleEvent_occurredAt_idx" ON "IntakeLifecycleEvent"("occurredAt");

-- AddForeignKey
ALTER TABLE "IntakeLifecycleEvent" ADD CONSTRAINT "IntakeLifecycleEvent_intakeRequestId_fkey" FOREIGN KEY ("intakeRequestId") REFERENCES "IntakeRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeLifecycleEvent" ADD CONSTRAINT "IntakeLifecycleEvent_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
