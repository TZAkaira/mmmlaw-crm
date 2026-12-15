-- CreateEnum
CREATE TYPE "IntakeStatus" AS ENUM ('SUBMITTED', 'ASSIGNED', 'PENDING_REVIEW', 'ACCEPTED', 'REJECTED', 'DEFERRED', 'ESCALATED_TO_ADMIN');

-- CreateEnum
CREATE TYPE "IntakePriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "CaseAssignmentRole" AS ENUM ('PRIMARY_COUNSEL', 'ASSOCIATE', 'PARALEGAL', 'REVIEWER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SystemLogAction" ADD VALUE 'INTAKE_SUBMITTED';
ALTER TYPE "SystemLogAction" ADD VALUE 'INTAKE_ASSIGNED';
ALTER TYPE "SystemLogAction" ADD VALUE 'INTAKE_ACCEPTED';
ALTER TYPE "SystemLogAction" ADD VALUE 'INTAKE_REJECTED';
ALTER TYPE "SystemLogAction" ADD VALUE 'INTAKE_DEFERRED';
ALTER TYPE "SystemLogAction" ADD VALUE 'INTAKE_ESCALATED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TimelineEventType" ADD VALUE 'CREATED';
ALTER TYPE "TimelineEventType" ADD VALUE 'TASK_COMPLETED';
ALTER TYPE "TimelineEventType" ADD VALUE 'EMPLOYEE_ADDED';
ALTER TYPE "TimelineEventType" ADD VALUE 'PROGRESS_UPDATED';

-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "completedTasks" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "createdByManagerId" TEXT,
ADD COLUMN     "progressPercentage" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totalTasks" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "assignedToUserId" TEXT,
ADD COLUMN     "caseFromIntakeId" TEXT;

-- CreateTable
CREATE TABLE "IntakeRequest" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "caseType" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "preferredArea" TEXT,
    "priority" "IntakePriority" NOT NULL,
    "status" "IntakeStatus" NOT NULL DEFAULT 'SUBMITTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewDeadline" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "assignedToManagerId" TEXT,
    "reviewedByAdminId" TEXT,
    "previousManagerId" TEXT,
    "rejectionReason" TEXT,
    "rejectionReasonRequired" BOOLEAN NOT NULL DEFAULT true,
    "deferralReason" TEXT,
    "createdCaseId" TEXT,
    "escalatedToAdminAt" TIMESTAMP(3),

    CONSTRAINT "IntakeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseAssignment" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "role" "CaseAssignmentRole" NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedByManagerId" TEXT NOT NULL,

    CONSTRAINT "CaseAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "intakeRequestId" TEXT,
    "caseId" TEXT,
    "taskId" TEXT,
    "performedById" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IntakeRequest_createdCaseId_key" ON "IntakeRequest"("createdCaseId");

-- CreateIndex
CREATE INDEX "IntakeRequest_clientId_idx" ON "IntakeRequest"("clientId");

-- CreateIndex
CREATE INDEX "IntakeRequest_assignedToManagerId_idx" ON "IntakeRequest"("assignedToManagerId");

-- CreateIndex
CREATE INDEX "IntakeRequest_status_idx" ON "IntakeRequest"("status");

-- CreateIndex
CREATE INDEX "IntakeRequest_priority_idx" ON "IntakeRequest"("priority");

-- CreateIndex
CREATE INDEX "IntakeRequest_reviewDeadline_idx" ON "IntakeRequest"("reviewDeadline");

-- CreateIndex
CREATE INDEX "IntakeRequest_createdAt_idx" ON "IntakeRequest"("createdAt");

-- CreateIndex
CREATE INDEX "CaseAssignment_caseId_idx" ON "CaseAssignment"("caseId");

-- CreateIndex
CREATE INDEX "CaseAssignment_employeeId_idx" ON "CaseAssignment"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "CaseAssignment_caseId_employeeId_key" ON "CaseAssignment"("caseId", "employeeId");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_performedById_idx" ON "AuditLog"("performedById");

-- CreateIndex
CREATE INDEX "AuditLog_timestamp_idx" ON "AuditLog"("timestamp");

-- CreateIndex
CREATE INDEX "Case_createdByManagerId_idx" ON "Case"("createdByManagerId");

-- CreateIndex
CREATE INDEX "Task_caseFromIntakeId_idx" ON "Task"("caseFromIntakeId");

-- AddForeignKey
ALTER TABLE "IntakeRequest" ADD CONSTRAINT "IntakeRequest_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeRequest" ADD CONSTRAINT "IntakeRequest_assignedToManagerId_fkey" FOREIGN KEY ("assignedToManagerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeRequest" ADD CONSTRAINT "IntakeRequest_reviewedByAdminId_fkey" FOREIGN KEY ("reviewedByAdminId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeRequest" ADD CONSTRAINT "IntakeRequest_previousManagerId_fkey" FOREIGN KEY ("previousManagerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeRequest" ADD CONSTRAINT "IntakeRequest_createdCaseId_fkey" FOREIGN KEY ("createdCaseId") REFERENCES "Case"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_createdByManagerId_fkey" FOREIGN KEY ("createdByManagerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_caseFromIntakeId_fkey" FOREIGN KEY ("caseFromIntakeId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_intakeRequestId_fkey" FOREIGN KEY ("intakeRequestId") REFERENCES "IntakeRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
