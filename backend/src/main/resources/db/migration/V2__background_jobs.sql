-- Only additions: the Next.js application ignores these tables and keeps working.

-- An AI analysis in progress. The result itself goes to "CvAnalysis".
CREATE TABLE "CvAnalysisJob" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "status" TEXT NOT NULL CHECK ("status" IN ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED')),
    "error" TEXT,
    "analysisId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "CvAnalysisJob_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CvAnalysisJob_applicationId_fkey" FOREIGN KEY ("applicationId")
        REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CvAnalysisJob_analysisId_fkey" FOREIGN KEY ("analysisId")
        REFERENCES "CvAnalysis"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "CvAnalysisJob_applicationId_idx" ON "CvAnalysisJob"("applicationId");
CREATE INDEX "CvAnalysisJob_analysisId_idx" ON "CvAnalysisJob"("analysisId");

-- One analysis at a time per application: a double click cannot pay for two.
CREATE UNIQUE INDEX "CvAnalysisJob_active_key" ON "CvAnalysisJob"("applicationId")
    WHERE "status" IN ('QUEUED', 'RUNNING');

-- Counters of Bucket4j, which chooses the format of "state".
CREATE TABLE "AnalysisQuota" (
    "id" TEXT NOT NULL,
    "state" BYTEA,
    "expiresAt" BIGINT,

    CONSTRAINT "AnalysisQuota_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AnalysisQuota_expiresAt_idx" ON "AnalysisQuota"("expiresAt");

-- One reminder per user and per day, even if two instances of the API run the job.
CREATE TABLE "SentReminder" (
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,

    CONSTRAINT "SentReminder_pkey" PRIMARY KEY ("userId", "day"),
    CONSTRAINT "SentReminder_userId_fkey" FOREIGN KEY ("userId")
        REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
