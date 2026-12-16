package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.DateTimeText;
import com.pfetracker.dto.validation.SafeText;
import com.pfetracker.entity.InterviewMode;
import com.pfetracker.entity.InterviewType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Optional;

/** Body of PATCH /api/interviews/{id}: every field may be absent. */
public record InterviewUpdateRequest(
        Optional<@NotNull(message = "Date et heure obligatoires.") @DateTimeText String> date,
        Optional<@NotNull(message = "Type invalide.") InterviewType> type,
        Optional<@NotNull(message = "Format invalide.") InterviewMode> mode,
        Optional<@SafeText @Size(max = 500, message = "500 caractères maximum.") String> location,
        Optional<@SafeText @Size(max = 50_000, message = "50 000 caractères maximum.") String> notes) {

    public InterviewUpdateRequest {
        location = Texts.emptyToNull(location);
        notes = Texts.emptyToNull(notes);
    }
}
