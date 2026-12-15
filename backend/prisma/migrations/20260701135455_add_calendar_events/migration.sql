-- CreateEnum
CREATE TYPE "CalendarEventKind" AS ENUM ('MANUAL', 'MEETING', 'TASK', 'COURT_HEARING', 'DOC_REQUEST', 'POA_EXPIRY', 'CASE_DEADLINE', 'DEADLINE');

-- CreateEnum
CREATE TYPE "CalendarEventStatus" AS ENUM ('UPCOMING', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "CalendarEvent" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "description" TEXT,
    "kind" "CalendarEventKind" NOT NULL DEFAULT 'MANUAL',
    "status" "CalendarEventStatus" NOT NULL DEFAULT 'UPCOMING',
    "priority" "PriorityLevel" NOT NULL DEFAULT 'MEDIUM',
    "startAt" TIMESTAMP(3) NOT NULL,
    "allDay" BOOLEAN NOT NULL DEFAULT false,
    "relatedCaseId" TEXT,
    "relatedTaskId" TEXT,
    "sourceType" VARCHAR(50),
    "sourceId" TEXT,
    "reminderMinutesBefore" INTEGER,
    "reminderAt" TIMESTAMP(3),
    "reminderSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CalendarEvent_ownerUserId_startAt_idx" ON "CalendarEvent"("ownerUserId", "startAt");

-- CreateIndex
CREATE INDEX "CalendarEvent_reminderAt_idx" ON "CalendarEvent"("reminderAt");

-- CreateIndex
CREATE INDEX "CalendarEvent_status_idx" ON "CalendarEvent"("status");

-- CreateIndex
CREATE INDEX "CalendarEvent_relatedCaseId_idx" ON "CalendarEvent"("relatedCaseId");

-- CreateIndex
CREATE UNIQUE INDEX "CalendarEvent_sourceType_sourceId_ownerUserId_key" ON "CalendarEvent"("sourceType", "sourceId", "ownerUserId");

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_relatedCaseId_fkey" FOREIGN KEY ("relatedCaseId") REFERENCES "Case"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_relatedTaskId_fkey" FOREIGN KEY ("relatedTaskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;
