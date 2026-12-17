package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.NewPassword;
import jakarta.validation.constraints.NotNull;

/**
 * Body of POST /api/auth/password-resets.
 *
 * @param token the one in the link received by e-mail
 */
public record PasswordResetRequest(
        @NotNull(message = "Lien incomplet.") String token, @NewPassword String password) {

    /** The default text of a record contains every field, so the password could end up in a log. */
    @Override
    public String toString() {
        return "PasswordResetRequest[...]";
    }
}
