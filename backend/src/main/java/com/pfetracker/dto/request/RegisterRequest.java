package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.EmailAddress;
import com.pfetracker.dto.validation.NewPassword;
import com.pfetracker.dto.validation.SafeText;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

/** Body of POST /api/auth/register. */
public record RegisterRequest(
        @SafeText
        @NotEmpty(message = "Le nom est obligatoire.")
        @Size(max = 100, message = "100 caractères maximum.") String name,
        @EmailAddress String email,
        @NewPassword String password) {

    public RegisterRequest {
        name = Texts.trim(name);
        email = Texts.email(email);
    }

    /** The default text of a record contains every field, so the password could end up in a log. */
    @Override
    public String toString() {
        return "RegisterRequest[...]";
    }
}
