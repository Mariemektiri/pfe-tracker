package com.pfetracker.dto.response;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.util.List;

/** An application with everything linked to it. In the JSON, the fields of the application are not nested. */
public record ApplicationDetailResponse(
        @JsonUnwrapped ApplicationResponse application,
        List<InterviewResponse> interviews,
        List<StatusChangeResponse> statusChanges,
        List<CvAnalysisSummaryResponse> cvAnalyses,
        SentCvResponse sentCv) {
}
