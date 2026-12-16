package com.pfetracker.dto.response;

import com.pfetracker.entity.CvAnalysisJob;

/**
 * @param analysisId address of the result, once SUCCEEDED
 * @param error message for the user, if FAILED
 */
public record AnalysisJobResponse(String id, CvAnalysisJob.Status status, String analysisId, String error) {

    public static AnalysisJobResponse from(CvAnalysisJob job) {
        return new AnalysisJobResponse(job.getId(), job.getStatus(), job.getAnalysisId(), job.getError());
    }
}
