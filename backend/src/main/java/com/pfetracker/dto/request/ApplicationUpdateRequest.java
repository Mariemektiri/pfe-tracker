package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.Day;
import com.pfetracker.dto.validation.SafeText;
import com.pfetracker.dto.validation.WebUrl;
import com.pfetracker.entity.ApplicationStatus;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Optional;

/** Body of PATCH /api/applications/{id}: every field may be absent. */
public record ApplicationUpdateRequest(
        Optional<@SafeText @NotEmpty(message = "L'entreprise est obligatoire.") @Size(max = 200, message = "200 caractères maximum.") String> company,
        Optional<@SafeText @NotEmpty(message = "Le poste est obligatoire.") @Size(max = 200, message = "200 caractères maximum.") String> position,
        Optional<@SafeText @Size(max = 2000, message = "Lien trop long.") @WebUrl String> offerUrl,
        Optional<@SafeText @Size(max = 50_000, message = "50 000 caractères maximum.") String> offerText,
        Optional<@NotNull(message = "Statut invalide.") ApplicationStatus> status,
        Optional<@Day String> appliedAt,
        Optional<@Day String> followUpAt,
        Optional<@SafeText @Size(max = 500, message = "500 caractères maximum.") String> contact,
        Optional<@SafeText @Size(max = 50_000, message = "50 000 caractères maximum.") String> notes,
        Optional<@SafeText @Size(max = 2000, message = "Lien trop long.") @WebUrl String> cvUrl) {

    public ApplicationUpdateRequest {
        company = Texts.trim(company);
        position = Texts.trim(position);
        offerUrl = Texts.emptyToNull(offerUrl);
        offerText = Texts.emptyToNull(offerText);
        appliedAt = emptyDay(appliedAt);
        followUpAt = emptyDay(followUpAt);
        contact = Texts.emptyToNull(contact);
        notes = Texts.emptyToNull(notes);
        cvUrl = Texts.emptyToNull(cvUrl);
    }

    private static Optional<String> emptyDay(Optional<String> day) {
        return day == null ? null : day.filter(value -> !value.isEmpty());
    }
}
