package com.pfetracker.controller;

import com.pfetracker.dto.request.InterviewUpdateRequest;
import com.pfetracker.dto.response.InterviewResponse;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.InterviewService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/interviews/{id}")
class InterviewController {

    private final InterviewService interviews;

    InterviewController(InterviewService interviews) {
        this.interviews = interviews;
    }

    @PatchMapping
    InterviewResponse update(
            @CurrentUserId String userId, @PathVariable String id, @Valid @RequestBody InterviewUpdateRequest body) {
        return interviews.update(userId, id, body);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@CurrentUserId String userId, @PathVariable String id) {
        interviews.delete(userId, id);
    }
}
