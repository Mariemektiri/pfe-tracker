package com.pfetracker.dto.response;

import com.pfetracker.entity.CvAnalysis;
import com.pfetracker.entity.CvAnalysisResult;
import com.pfetracker.entity.CvVersion;
import java.time.Instant;

public record CvAnalysisResponse(
        String id,
        String applicationId,
        String cvVersionId,
        String cvName,
        String model,
        CvAnalysisResult result,
        Instant createdAt,
        Application application,
        Cv cvVersion) {

    public record Application(String company, String position) {
    }

    /** The date tells the page whether the CV has changed since the analysis. */
    public record Cv(String id, Instant updatedAt) {
    }

    public static CvAnalysisResponse from(CvAnalysis c) {
        CvVersion cv = c.getCvVersion();
        return new CvAnalysisResponse(
                c.getId(), c.getApplication().getId(), cv == null ? null : cv.getId(), c.getCvName(),
                c.getModel(), c.getResult(), c.getCreatedAt(),
                new Application(c.getApplication().getCompany(), c.getApplication().getPosition()),
                cv == null ? null : new Cv(cv.getId(), cv.getUpdatedAt()));
    }
}
