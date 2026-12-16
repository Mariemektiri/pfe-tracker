package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.DateTimeText;
import com.pfetracker.dto.validation.SafeText;
import com.pfetracker.entity.InterviewMode;
import com.pfetracker.entity.InterviewType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Optional;

/**
 * Body of POST /api/applications/{id}/interviews. The date stays a text: without an offset, it must be
 * read in the time zone of the user, which only the service knows.
 */
public record InterviewCreateRequest(
        @NotNull(message = "Date et heure obligatoires.") @DateTimeText String date,
        @NotNull(message = "Type invalide.") InterviewType type,
        @NotNull(message = "Format invalide.") InterviewMode mode,
        Optional<@SafeText @Size(max = 500, message = "500 caractères maximum.") String> location,
        Optional<@SafeText @Size(max = 50_000, message = "50 000 caractères maximum.") String> notes) {

    public InterviewCreateRequest {
        location = Texts.emptyToNull(location);
        notes = Texts.emptyToNull(notes);
    }
}
