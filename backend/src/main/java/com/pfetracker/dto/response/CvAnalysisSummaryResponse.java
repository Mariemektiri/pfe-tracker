package com.pfetracker.dto.response;

import com.pfetracker.repository.CvAnalysisRepository;
import java.time.Instant;

/** An analysis in a list, without its result. */
public record CvAnalysisSummaryResponse(String id, String cvName, Instant createdAt) {

    public static CvAnalysisSummaryResponse from(CvAnalysisRepository.Info c) {
        return new CvAnalysisSummaryResponse(c.id(), c.cvName(), c.createdAt());
    }
}
