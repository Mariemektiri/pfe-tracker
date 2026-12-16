package com.pfetracker.service;

import com.pfetracker.entity.SentCv;
import com.pfetracker.repository.SentCvRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** A sent CV belongs to the owner of its application. */
@Service
@Transactional(readOnly = true)
public class SentCvService {

    public record PdfFile(String name, byte[] content) {
    }

    private final SentCvRepository sentCvs;

    SentCvService(SentCvRepository sentCvs) {
        this.sentCvs = sentCvs;
    }

    public PdfFile get(String userId, String applicationId) {
        SentCv cv = sentCvs.findFile(applicationId, userId).orElseThrow(ApiException::notFound);
        return new PdfFile(cv.getFileName(), cv.getPdf());
    }
}
