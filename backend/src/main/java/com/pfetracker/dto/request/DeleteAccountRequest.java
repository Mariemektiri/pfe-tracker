package com.pfetracker.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

/**
 * Body of DELETE /api/me.
 *
 * @param confirmation the password, or the e-mail address of an account that only uses Google
 */
public record DeleteAccountRequest(
        @NotEmpty(message = "Confirmation incorrecte.")
        @Size(max = 254, message = "Confirmation incorrecte.") String confirmation) {

    /** The default text of a record contains every field, so the password could end up in a log. */
    @Override
    public String toString() {
        return "DeleteAccountRequest[...]";
    }
}
