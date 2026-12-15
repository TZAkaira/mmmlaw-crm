-- DATA-1: remove the dead, unmaintained Case.documentCount denormalized field.
ALTER TABLE "Case" DROP COLUMN IF EXISTS "documentCount";
