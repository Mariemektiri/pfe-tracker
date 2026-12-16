package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.SafeText;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Body of POST /api/applications/{id}/analyses. */
public record CvAnalysisRequest(
        @SafeText @NotNull(message = "Choisissez un CV.") @Size(max = 100, message = "CV invalide.") String cvVersionId,
        // The minimum avoids spending an analysis on an incomplete paste.
        @SafeText
        @NotNull(message = "Collez le texte complet de l'offre.")
        @Size(min = 100, message = "Collez le texte complet de l'offre.")
        @Size(max = 50_000, message = "50 000 caractères maximum.") String offerText) {

    public CvAnalysisRequest {
        offerText = Texts.trim(offerText);
    }
}
