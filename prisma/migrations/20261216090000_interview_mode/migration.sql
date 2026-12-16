-- Format de l'entretien. Les entretiens existants : à distance si le lieu est un lien web.
CREATE TYPE "InterviewMode" AS ENUM ('ONSITE', 'REMOTE');

ALTER TABLE "Interview" ADD COLUMN "mode" "InterviewMode";
UPDATE "Interview" SET "mode" = CASE
  WHEN "location" ~* '^https?://' THEN 'REMOTE'::"InterviewMode"
  ELSE 'ONSITE'::"InterviewMode"
END;
ALTER TABLE "Interview" ALTER COLUMN "mode" SET NOT NULL;

-- Types limités à RH et technique. S'il existe un entretien MANAGER ou OTHER, la
-- migration s'arrête sans rien modifier : il faut d'abord choisir son nouveau type.
ALTER TYPE "InterviewType" RENAME TO "InterviewType_old";
CREATE TYPE "InterviewType" AS ENUM ('HR', 'TECHNICAL');
ALTER TABLE "Interview" ALTER COLUMN "type" TYPE "InterviewType" USING ("type"::text::"InterviewType");
DROP TYPE "InterviewType_old";
