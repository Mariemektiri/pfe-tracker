package com.pfetracker.dto.response;

import com.pfetracker.entity.Interview;
import com.pfetracker.entity.InterviewMode;
import com.pfetracker.entity.InterviewType;
import java.time.Instant;

public record InterviewResponse(
        String id,
        String applicationId,
        Instant date,
        InterviewType type,
        InterviewMode mode,
        String location,
        String notes,
        Instant createdAt,
        Instant updatedAt) {

    public static InterviewResponse from(Interview i) {
        return new InterviewResponse(
                i.getId(), i.getApplication().getId(), i.getDate(), i.getType(), i.getMode(),
                i.getLocation(), i.getNotes(), i.getCreatedAt(), i.getUpdatedAt());
    }
}
