-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM ('IDENTITY', 'CONTRACT', 'COURT_FILING', 'EVIDENCE', 'CORRESPONDENCE', 'POWER_OF_ATTORNEY', 'FINANCIAL', 'WITNESS_STATEMENT', 'EXPERT_REPORT', 'INTAKE_ATTACHMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PENDING_REVIEW', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "POAStatus" AS ENUM ('DRAFT', 'PENDING_CLIENT', 'CLIENT_UPLOADED', 'UNDER_REVIEW', 'APPROVED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "DocumentVisibility" AS ENUM ('CLIENT', 'INTERNAL', 'MANAGEMENT_ONLY');

-- CreateEnum
CREATE TYPE "RequestedDocumentStatus" AS ENUM ('PENDING', 'OVERDUE', 'FULFILLED', 'CANCELLED', 'WAIVED');

-- CreateEnum
CREATE TYPE "DocumentAuditAction" AS ENUM ('UPLOADED', 'VIEWED', 'DOWNLOADED', 'LABELED', 'CATEGORIZED', 'STATUS_CHANGED', 'VISIBILITY_CHANGED', 'VERSION_ADDED', 'DELETED', 'RESTORED', 'POA_INITIATED', 'POA_SIGNED', 'POA_APPROVED', 'POA_REVOKED', 'DOCUMENT_REQUESTED', 'REQUEST_FULFILLED', 'REQUEST_CANCELLED');

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "description" TEXT,
    "category" "DocumentCategory" NOT NULL DEFAULT 'OTHER',
    "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "fileType" "DocumentFileType" NOT NULL,
    "visibility" "DocumentVisibility" NOT NULL DEFAULT 'CLIENT',
    "intakeRequestId" TEXT,
    "caseId" TEXT,
    "uploadedById" TEXT NOT NULL,
    "currentVersionId" TEXT,
    "fileName" VARCHAR(500) NOT NULL,
    "filePath" VARCHAR(1000) NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" VARCHAR(255) NOT NULL,
    "checksum" VARCHAR(128),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentVersion" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "fileName" VARCHAR(500) NOT NULL,
    "filePath" VARCHAR(1000) NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" VARCHAR(255) NOT NULL,
    "checksum" VARCHAR(128),
    "uploadedById" TEXT NOT NULL,
    "changeNote" TEXT,
    "isOriginal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentLabel" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "nameAr" VARCHAR(100),
    "color" VARCHAR(7) NOT NULL DEFAULT '#6B7280',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentLabel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentLabelAssignment" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "labelId" TEXT NOT NULL,
    "assignedById" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentLabelAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalPOA" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "poaType" VARCHAR(255) NOT NULL,
    "poaTypeAr" VARCHAR(255),
    "scope" TEXT NOT NULL,
    "principalId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "documentId" TEXT,
    "status" "POAStatus" NOT NULL DEFAULT 'DRAFT',
    "najizReferenceNumber" VARCHAR(100),
    "najizCaseNumber" VARCHAR(100),
    "najizSubmittedAt" TIMESTAMP(3),
    "najizNotes" TEXT,
    "issuedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalPOA_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentAuditLog" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "action" "DocumentAuditAction" NOT NULL,
    "performedById" TEXT NOT NULL,
    "details" TEXT,
    "ipAddress" VARCHAR(50),
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestedDocument" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "description" TEXT,
    "category" "DocumentCategory" NOT NULL DEFAULT 'OTHER',
    "requestedById" TEXT NOT NULL,
    "assignedToId" TEXT NOT NULL,
    "status" "RequestedDocumentStatus" NOT NULL DEFAULT 'PENDING',
    "dueDate" TIMESTAMP(3) NOT NULL,
    "fulfilledAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancelledReason" TEXT,
    "waivedReason" TEXT,
    "fulfilledDocumentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RequestedDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Document_currentVersionId_key" ON "Document"("currentVersionId");

-- CreateIndex
CREATE INDEX "Document_intakeRequestId_idx" ON "Document"("intakeRequestId");

-- CreateIndex
CREATE INDEX "Document_caseId_idx" ON "Document"("caseId");

-- CreateIndex
CREATE INDEX "Document_uploadedById_idx" ON "Document"("uploadedById");

-- CreateIndex
CREATE INDEX "Document_category_idx" ON "Document"("category");

-- CreateIndex
CREATE INDEX "Document_status_idx" ON "Document"("status");

-- CreateIndex
CREATE INDEX "Document_visibility_idx" ON "Document"("visibility");

-- CreateIndex
CREATE INDEX "Document_createdAt_idx" ON "Document"("createdAt");

-- CreateIndex
CREATE INDEX "Document_deletedAt_idx" ON "Document"("deletedAt");

-- CreateIndex
CREATE INDEX "DocumentVersion_documentId_idx" ON "DocumentVersion"("documentId");

-- CreateIndex
CREATE INDEX "DocumentVersion_uploadedById_idx" ON "DocumentVersion"("uploadedById");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVersion_documentId_versionNumber_key" ON "DocumentVersion"("documentId", "versionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentLabel_name_key" ON "DocumentLabel"("name");

-- CreateIndex
CREATE INDEX "DocumentLabel_name_idx" ON "DocumentLabel"("name");

-- CreateIndex
CREATE INDEX "DocumentLabelAssignment_documentId_idx" ON "DocumentLabelAssignment"("documentId");

-- CreateIndex
CREATE INDEX "DocumentLabelAssignment_labelId_idx" ON "DocumentLabelAssignment"("labelId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentLabelAssignment_documentId_labelId_key" ON "DocumentLabelAssignment"("documentId", "labelId");

-- CreateIndex
CREATE UNIQUE INDEX "LegalPOA_documentId_key" ON "LegalPOA"("documentId");

-- CreateIndex
CREATE INDEX "LegalPOA_caseId_idx" ON "LegalPOA"("caseId");

-- CreateIndex
CREATE INDEX "LegalPOA_principalId_idx" ON "LegalPOA"("principalId");

-- CreateIndex
CREATE INDEX "LegalPOA_agentId_idx" ON "LegalPOA"("agentId");

-- CreateIndex
CREATE INDEX "LegalPOA_status_idx" ON "LegalPOA"("status");

-- CreateIndex
CREATE INDEX "LegalPOA_najizReferenceNumber_idx" ON "LegalPOA"("najizReferenceNumber");

-- CreateIndex
CREATE INDEX "DocumentAuditLog_documentId_idx" ON "DocumentAuditLog"("documentId");

-- CreateIndex
CREATE INDEX "DocumentAuditLog_performedById_idx" ON "DocumentAuditLog"("performedById");

-- CreateIndex
CREATE INDEX "DocumentAuditLog_action_idx" ON "DocumentAuditLog"("action");

-- CreateIndex
CREATE INDEX "DocumentAuditLog_timestamp_idx" ON "DocumentAuditLog"("timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "RequestedDocument_fulfilledDocumentId_key" ON "RequestedDocument"("fulfilledDocumentId");

-- CreateIndex
CREATE INDEX "RequestedDocument_caseId_idx" ON "RequestedDocument"("caseId");

-- CreateIndex
CREATE INDEX "RequestedDocument_requestedById_idx" ON "RequestedDocument"("requestedById");

-- CreateIndex
CREATE INDEX "RequestedDocument_assignedToId_idx" ON "RequestedDocument"("assignedToId");

-- CreateIndex
CREATE INDEX "RequestedDocument_status_idx" ON "RequestedDocument"("status");

-- CreateIndex
CREATE INDEX "RequestedDocument_dueDate_idx" ON "RequestedDocument"("dueDate");

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_intakeRequestId_fkey" FOREIGN KEY ("intakeRequestId") REFERENCES "IntakeRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentLabelAssignment" ADD CONSTRAINT "DocumentLabelAssignment_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentLabelAssignment" ADD CONSTRAINT "DocumentLabelAssignment_labelId_fkey" FOREIGN KEY ("labelId") REFERENCES "DocumentLabel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentLabelAssignment" ADD CONSTRAINT "DocumentLabelAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalPOA" ADD CONSTRAINT "LegalPOA_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalPOA" ADD CONSTRAINT "LegalPOA_principalId_fkey" FOREIGN KEY ("principalId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalPOA" ADD CONSTRAINT "LegalPOA_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalPOA" ADD CONSTRAINT "LegalPOA_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalPOA" ADD CONSTRAINT "LegalPOA_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentAuditLog" ADD CONSTRAINT "DocumentAuditLog_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentAuditLog" ADD CONSTRAINT "DocumentAuditLog_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestedDocument" ADD CONSTRAINT "RequestedDocument_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestedDocument" ADD CONSTRAINT "RequestedDocument_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestedDocument" ADD CONSTRAINT "RequestedDocument_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestedDocument" ADD CONSTRAINT "RequestedDocument_fulfilledDocumentId_fkey" FOREIGN KEY ("fulfilledDocumentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;
