package com.pfetracker.dto.response;

import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.repository.ApplicationRow;
import java.time.Instant;
import java.time.LocalDate;

/** An application in a list: no long text, but says whether a follow-up is due. */
public record ApplicationSummaryResponse(
        String id,
        String userId,
        String company,
        String position,
        String offerUrl,
        ApplicationStatus status,
        Instant appliedAt,
        Instant followUpAt,
        String contact,
        String cvUrl,
        Instant createdAt,
        Instant updatedAt,
        boolean followUpDue) {

    /** @param today the current day in the time zone of the user */
    public static ApplicationSummaryResponse from(ApplicationRow a, LocalDate today) {
        boolean followUpDue = a.followUpAt() != null
                && !a.followUpAt().isAfter(today)
                && ApplicationStatus.AWAITING_REPLY.contains(a.status());
        return new ApplicationSummaryResponse(
                a.id(), a.userId(), a.company(), a.position(), a.offerUrl(), a.status(),
                Days.toInstant(a.appliedAt()), Days.toInstant(a.followUpAt()),
                a.contact(), a.cvUrl(), a.createdAt(), a.updatedAt(), followUpDue);
    }
}
