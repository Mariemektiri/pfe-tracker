package com.pfetracker.dto.response;

import com.pfetracker.entity.Application;
import com.pfetracker.entity.ApplicationStatus;
import java.time.Instant;

/** An application alone: answer to a creation or a change. */
public record ApplicationResponse(
        String id,
        String userId,
        String company,
        String position,
        String offerUrl,
        String offerText,
        ApplicationStatus status,
        Instant appliedAt,
        Instant followUpAt,
        String contact,
        String notes,
        String cvUrl,
        Instant createdAt,
        Instant updatedAt) {

    public static ApplicationResponse from(Application a) {
        return new ApplicationResponse(
                a.getId(), a.getUserId(), a.getCompany(), a.getPosition(), a.getOfferUrl(), a.getOfferText(),
                a.getStatus(), Days.toInstant(a.getAppliedAt()), Days.toInstant(a.getFollowUpAt()),
                a.getContact(), a.getNotes(), a.getCvUrl(), a.getCreatedAt(), a.getUpdatedAt());
    }
}
