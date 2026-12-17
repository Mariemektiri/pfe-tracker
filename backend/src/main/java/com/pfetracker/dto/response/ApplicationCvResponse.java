package com.pfetracker.dto.response;

import com.pfetracker.repository.SentCvRepository.ApplicationCv;

/** An application and the CV sent with it: a PDF, a link to its source, or both. */
public record ApplicationCvResponse(
        String id, String company, String position, String cvUrl, SentCvResponse sentCv) {

    public static ApplicationCvResponse from(ApplicationCv a) {
        SentCvResponse file = a.fileName() == null
                ? null : new SentCvResponse(a.id(), a.fileName(), a.size(), a.addedAt());
        return new ApplicationCvResponse(a.id(), a.company(), a.position(), a.cvUrl(), file);
    }
}
