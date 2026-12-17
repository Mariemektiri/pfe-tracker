package com.pfetracker.dto.request;

import jakarta.validation.constraints.NotNull;

/** Body of PUT /api/me/detected-time-zone. */
public record TimeZoneRequest(@NotNull(message = "Fuseau horaire inconnu.") String timeZone) {
}
