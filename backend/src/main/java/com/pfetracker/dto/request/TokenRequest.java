package com.pfetracker.dto.request;

import jakarta.validation.constraints.NotNull;

/**
 * Body of POST /api/auth/email-verifications.
 *
 * @param token the one in the link received by e-mail
 */
public record TokenRequest(@NotNull(message = "Lien incomplet.") String token) {

    /** The default text of a record contains every field, so the token could end up in a log. */
    @Override
    public String toString() {
        return "TokenRequest[...]";
    }
}
