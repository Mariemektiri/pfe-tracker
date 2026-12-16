package com.pfetracker.dto.response;

import com.pfetracker.repository.SentCvInfo;
import java.time.Instant;

/** The PDF sent with an application, without the file itself. */
public record SentCvResponse(String applicationId, String fileName, int size, Instant addedAt) {

    public static SentCvResponse from(SentCvInfo s) {
        return new SentCvResponse(s.applicationId(), s.fileName(), s.size(), s.addedAt());
    }
}
