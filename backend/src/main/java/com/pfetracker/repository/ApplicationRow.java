package com.pfetracker.repository;

import com.pfetracker.entity.ApplicationStatus;
import java.time.Instant;
import java.time.LocalDate;

/** An application without its long texts, for lists. */
public record ApplicationRow(
        String id,
        String userId,
        String company,
        String position,
        String offerUrl,
        ApplicationStatus status,
        LocalDate appliedAt,
        LocalDate followUpAt,
        String contact,
        String cvUrl,
        Instant createdAt,
        Instant updatedAt) {
}
