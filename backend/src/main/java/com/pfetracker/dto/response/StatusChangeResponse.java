package com.pfetracker.dto.response;

import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.entity.StatusChange;
import java.time.Instant;

public record StatusChangeResponse(
        String id, String applicationId, ApplicationStatus from, ApplicationStatus to, Instant changedAt) {

    public static StatusChangeResponse from(StatusChange s) {
        return new StatusChangeResponse(
                s.getId(), s.getApplication().getId(), s.getFrom(), s.getTo(), s.getChangedAt());
    }
}
