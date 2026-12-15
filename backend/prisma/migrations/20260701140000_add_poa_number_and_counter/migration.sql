-- AlterTable: POA number (nullable unique; existing rows keep NULL)
ALTER TABLE "LegalPOA" ADD COLUMN "poaNumber" VARCHAR(50);

-- CreateIndex
CREATE UNIQUE INDEX "LegalPOA_poaNumber_key" ON "LegalPOA"("poaNumber");

-- CreateTable: concurrency-safe numbering counter
CREATE TABLE "Counter" (
    "key" VARCHAR(100) NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Counter_pkey" PRIMARY KEY ("key")
);
