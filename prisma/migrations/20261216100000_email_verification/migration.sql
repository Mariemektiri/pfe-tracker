-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailReminders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "verificationSentAt" TIMESTAMP(3);

-- Les comptes Google existants ont une adresse déjà vérifiée par Google.
UPDATE "User" SET "emailVerified" = CURRENT_TIMESTAMP
WHERE "emailVerified" IS NULL
  AND EXISTS (SELECT 1 FROM "Account" WHERE "Account"."userId" = "User"."id" AND "Account"."provider" = 'google');
