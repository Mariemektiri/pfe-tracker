package com.pfetracker.controller;

import com.pfetracker.dto.response.ApplicationCvResponse;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.SentCvService;
import com.pfetracker.service.SentCvService.PdfFile;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.UriUtils;

/** The PDF sent with each application. */
@RestController
class SentCvController {

    private final SentCvService sentCvs;

    SentCvController(SentCvService sentCvs) {
        this.sentCvs = sentCvs;
    }

    @GetMapping("/api/sent-cvs")
    List<ApplicationCvResponse> list(@CurrentUserId String userId) {
        return sentCvs.list(userId);
    }

    /** Shows the PDF in the browser. The name is encoded: accents and quotes stay harmless. */
    @GetMapping("/api/applications/{id}/cv")
    ResponseEntity<byte[]> get(@CurrentUserId String userId, @PathVariable String id) {
        PdfFile file = sentCvs.get(userId, id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "inline; filename*=UTF-8''" + UriUtils.encode(file.name(), StandardCharsets.UTF_8))
                .body(file.content());
    }

    @PutMapping("/api/applications/{id}/cv")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void save(@CurrentUserId String userId, @PathVariable String id, @RequestPart MultipartFile pdf)
            throws IOException {
        sentCvs.save(userId, id, new PdfFile(pdf.getOriginalFilename(), pdf.getBytes()));
    }

    @DeleteMapping("/api/applications/{id}/cv")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@CurrentUserId String userId, @PathVariable String id) {
        sentCvs.delete(userId, id);
    }
}
