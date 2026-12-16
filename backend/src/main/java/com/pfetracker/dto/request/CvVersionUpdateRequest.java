package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.SafeText;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.Optional;

/** Body of PATCH /api/cv-versions/{id}: every field may be absent. */
public record CvVersionUpdateRequest(
        Optional<@SafeText @NotEmpty(message = "Le nom est obligatoire.") @Size(max = 200, message = "200 caractères maximum.") String> name,
        Optional<@SafeText @NotEmpty(message = "Collez le texte de votre CV.") @Size(max = 50_000, message = "50 000 caractères maximum.") String> content) {

    public CvVersionUpdateRequest {
        name = Texts.trim(name);
        content = Texts.trim(content);
    }
}
