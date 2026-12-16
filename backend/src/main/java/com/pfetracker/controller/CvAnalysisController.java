package com.pfetracker.controller;

import com.pfetracker.dto.request.CvAnalysisRequest;
import com.pfetracker.dto.response.AnalysisJobResponse;
import com.pfetracker.dto.response.AnalysisQuotaResponse;
import com.pfetracker.dto.response.CvAnalysisResponse;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.CvAnalysisService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class CvAnalysisController {

    private final CvAnalysisService analyses;

    CvAnalysisController(CvAnalysisService analyses) {
        this.analyses = analyses;
    }

    /** 202 "Accepted": the work has not been done yet. The page then reads the status of the job. */
    @PostMapping("/api/applications/{id}/analyses")
    @ResponseStatus(HttpStatus.ACCEPTED)
    AnalysisJobResponse start(
            @CurrentUserId String userId, @PathVariable String id, @Valid @RequestBody CvAnalysisRequest body) {
        return analyses.start(userId, id, body);
    }

    @GetMapping("/api/analysis-jobs/{id}")
    AnalysisJobResponse job(@CurrentUserId String userId, @PathVariable String id) {
        return analyses.job(userId, id);
    }

    @GetMapping("/api/applications/{id}/analyses/{analysisId}")
    CvAnalysisResponse get(
            @CurrentUserId String userId, @PathVariable String id, @PathVariable String analysisId) {
        return analyses.get(userId, id, analysisId);
    }

    @GetMapping("/api/me/analysis-quota")
    AnalysisQuotaResponse quota(@CurrentUserId String userId) {
        return analyses.quota(userId);
    }
}
