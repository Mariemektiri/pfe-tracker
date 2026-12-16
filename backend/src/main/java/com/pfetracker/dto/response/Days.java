package com.pfetracker.dto.response;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

final class Days {

    private Days() {
    }

    /** The Next.js API writes a day as midnight UTC: 2026-12-16T00:00:00.000Z. */
    static Instant toInstant(LocalDate day) {
        return day == null ? null : day.atStartOfDay(ZoneOffset.UTC).toInstant();
    }
}
