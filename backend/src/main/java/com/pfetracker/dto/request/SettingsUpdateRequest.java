package com.pfetracker.dto.request;

import jakarta.validation.constraints.NotNull;
import java.util.Optional;

/** Body of PATCH /api/me: every field may be absent, but not null. */
public record SettingsUpdateRequest(
        Optional<@NotNull(message = "Fuseau horaire inconnu.") String> timeZone,
        Optional<@NotNull(message = "Valeur invalide.") Boolean> emailReminders) {
}
