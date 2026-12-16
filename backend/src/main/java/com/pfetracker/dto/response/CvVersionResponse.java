package com.pfetracker.dto.response;

import com.pfetracker.entity.CvVersion;
import java.time.Instant;

public record CvVersionResponse(
        String id, String userId, String name, String content, Instant createdAt, Instant updatedAt) {

    public static CvVersionResponse from(CvVersion c) {
        return new CvVersionResponse(
                c.getId(), c.getUserId(), c.getName(), c.getContent(), c.getCreatedAt(), c.getUpdatedAt());
    }
}
