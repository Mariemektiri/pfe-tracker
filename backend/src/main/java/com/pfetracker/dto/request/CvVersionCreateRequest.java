package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.SafeText;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

/** Body of POST /api/cv-versions. */
public record CvVersionCreateRequest(
        @SafeText @NotEmpty(message = "Le nom est obligatoire.") @Size(max = 200, message = "200 caractères maximum.") String name,
        @SafeText @NotEmpty(message = "Collez le texte de votre CV.") @Size(max = 50_000, message = "50 000 caractères maximum.") String content) {

    public CvVersionCreateRequest {
        name = Texts.trim(name);
        content = Texts.trim(content);
    }
}
