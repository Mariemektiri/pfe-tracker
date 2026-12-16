package com.pfetracker.controller;

import com.pfetracker.dto.request.CvVersionCreateRequest;
import com.pfetracker.dto.request.CvVersionUpdateRequest;
import com.pfetracker.dto.response.CvVersionResponse;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.CvVersionService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/cv-versions")
class CvVersionController {

    private final CvVersionService cvVersions;

    CvVersionController(CvVersionService cvVersions) {
        this.cvVersions = cvVersions;
    }

    @GetMapping
    List<CvVersionResponse> list(@CurrentUserId String userId) {
        return cvVersions.list(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    CvVersionResponse create(@CurrentUserId String userId, @Valid @RequestBody CvVersionCreateRequest body) {
        return cvVersions.create(userId, body);
    }

    @GetMapping("/{id}")
    CvVersionResponse get(@CurrentUserId String userId, @PathVariable String id) {
        return cvVersions.get(userId, id);
    }

    @PatchMapping("/{id}")
    CvVersionResponse update(
            @CurrentUserId String userId, @PathVariable String id, @Valid @RequestBody CvVersionUpdateRequest body) {
        return cvVersions.update(userId, id, body);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@CurrentUserId String userId, @PathVariable String id) {
        cvVersions.delete(userId, id);
    }
}
