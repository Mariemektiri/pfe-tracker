-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "cvUrl" TEXT;

-- CreateTable
CREATE TABLE "SentCv" (
    "applicationId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "pdf" BYTEA NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SentCv_pkey" PRIMARY KEY ("applicationId")
);

-- AddForeignKey
ALTER TABLE "SentCv" ADD CONSTRAINT "SentCv_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
