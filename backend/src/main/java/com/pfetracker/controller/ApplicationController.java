package com.pfetracker.controller;

import com.pfetracker.dto.request.ApplicationCreateRequest;
import com.pfetracker.dto.request.ApplicationSort;
import com.pfetracker.dto.request.ApplicationUpdateRequest;
import com.pfetracker.dto.request.InterviewCreateRequest;
import com.pfetracker.dto.request.PageQuery;
import com.pfetracker.dto.response.ApplicationDetailResponse;
import com.pfetracker.dto.response.ApplicationResponse;
import com.pfetracker.dto.response.ApplicationSummaryResponse;
import com.pfetracker.dto.response.InterviewResponse;
import com.pfetracker.dto.response.StatusChangeResponse;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.ApiException;
import com.pfetracker.service.ApplicationService;
import com.pfetracker.service.InterviewService;
import com.pfetracker.service.SentCvService;
import com.pfetracker.service.SentCvService.PdfFile;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Stream;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriUtils;

@RestController
@RequestMapping("/api/applications")
class ApplicationController {

    private final ApplicationService applications;
    private final InterviewService interviews;
    private final SentCvService sentCvs;

    ApplicationController(ApplicationService applications, InterviewService interviews, SentCvService sentCvs) {
        this.applications = applications;
        this.interviews = interviews;
        this.sentCvs = sentCvs;
    }

    @GetMapping
    ResponseEntity<List<ApplicationSummaryResponse>> list(
            @CurrentUserId String userId,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "") String q,
            @RequestParam(required = false) String followUpDue,
            @RequestParam(required = false) String sort,
            @Valid PageQuery page) {
        String search = q.strip();
        if (search.length() > 200 || search.indexOf('\0') >= 0) throw invalid("q", "200 caractères maximum.");
        Boolean due = choice("followUpDue", followUpDue, "Valeur invalide.", String::valueOf, true, false);
        ApplicationSort order =
                choice("sort", sort, "Tri invalide.", ApplicationSort::parameter, ApplicationSort.values());
        return Paged.list(applications.list(
                userId,
                choice("status", status, "Statut invalide.", ApplicationStatus::name, ApplicationStatus.values()),
                search,
                Boolean.TRUE.equals(due),
                order == null ? ApplicationSort.UPDATED_AT_DESC : order,
                page));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ApplicationResponse create(@CurrentUserId String userId, @Valid @RequestBody ApplicationCreateRequest body) {
        return applications.create(userId, body);
    }

    @GetMapping("/{id}")
    ApplicationDetailResponse get(@CurrentUserId String userId, @PathVariable String id) {
        return applications.get(userId, id);
    }

    @PatchMapping("/{id}")
    ApplicationResponse update(
            @CurrentUserId String userId, @PathVariable String id, @Valid @RequestBody ApplicationUpdateRequest body) {
        return applications.update(userId, id, body);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@CurrentUserId String userId, @PathVariable String id) {
        applications.delete(userId, id);
    }

    @GetMapping("/{id}/status-changes")
    ResponseEntity<List<StatusChangeResponse>> listStatusChanges(
            @CurrentUserId String userId, @PathVariable String id, @Valid PageQuery page) {
        return Paged.list(applications.statusChanges(userId, id, page));
    }

    @GetMapping("/{id}/interviews")
    ResponseEntity<List<InterviewResponse>> listInterviews(
            @CurrentUserId String userId, @PathVariable String id, @Valid PageQuery page) {
        return Paged.list(interviews.list(userId, id, page));
    }

    @PostMapping("/{id}/interviews")
    @ResponseStatus(HttpStatus.CREATED)
    InterviewResponse createInterview(
            @CurrentUserId String userId, @PathVariable String id, @Valid @RequestBody InterviewCreateRequest body) {
        return interviews.create(userId, id, body);
    }

    /** Shows the PDF in the browser. The name is encoded: accents and quotes stay harmless. */
    @GetMapping("/{id}/cv")
    ResponseEntity<byte[]> getSentCv(@CurrentUserId String userId, @PathVariable String id) {
        PdfFile file = sentCvs.get(userId, id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "inline; filename*=UTF-8''" + UriUtils.encode(file.name(), StandardCharsets.UTF_8))
                .body(file.content());
    }

    /** Null when the parameter is absent. */
    @SafeVarargs
    private static <T> T choice(
            String name, String value, String message, Function<T, String> text, T... choices) {
        if (value == null) return null;
        return Stream.of(choices).filter(choice -> text.apply(choice).equals(value)).findFirst()
                .orElseThrow(() -> invalid(name, message));
    }

    private static ApiException invalid(String parameter, String message) {
        return new ApiException(ApiException.Kind.INVALID_INPUT, ApiErrors.line(parameter, message));
    }
}
