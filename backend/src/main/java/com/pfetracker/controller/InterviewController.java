package com.pfetracker.controller;

import com.pfetracker.dto.request.InterviewUpdateRequest;
import com.pfetracker.dto.request.PageQuery;
import com.pfetracker.dto.response.InterviewResponse;
import com.pfetracker.dto.response.InterviewWithApplicationResponse;
import com.pfetracker.dto.response.InterviewsResponse;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.InterviewService;
import com.pfetracker.service.InterviewService.UserInterviews;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/interviews")
class InterviewController {

    private final InterviewService interviews;

    InterviewController(InterviewService interviews) {
        this.interviews = interviews;
    }

    @GetMapping
    ResponseEntity<InterviewsResponse> list(@CurrentUserId String userId, @Valid PageQuery page) {
        UserInterviews all = interviews.listAll(userId, page);
        return Paged.withTotal(new InterviewsResponse(all.upcoming(), all.past().getContent()), all.past());
    }

    @GetMapping("/{id}")
    InterviewWithApplicationResponse get(@CurrentUserId String userId, @PathVariable String id) {
        return interviews.get(userId, id);
    }

    @PatchMapping("/{id}")
    InterviewResponse update(
            @CurrentUserId String userId, @PathVariable String id, @Valid @RequestBody InterviewUpdateRequest body) {
        return interviews.update(userId, id, body);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@CurrentUserId String userId, @PathVariable String id) {
        interviews.delete(userId, id);
    }
}
