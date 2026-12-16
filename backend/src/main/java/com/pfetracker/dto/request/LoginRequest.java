package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.EmailAddress;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Body of POST /api/auth/login. */
public record LoginRequest(
        @EmailAddress String email,
        @NotNull(message = "Le mot de passe est obligatoire.")
        @Size(min = 1, max = 200, message = "Mot de passe invalide.") String password) {

    public LoginRequest {
        email = Texts.email(email);
    }

    /** The default text of a record contains every field, so the password could end up in a log. */
    @Override
    public String toString() {
        return "LoginRequest[...]";
    }
}
