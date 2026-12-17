package com.pfetracker.dto.request;

import com.pfetracker.dto.validation.EmailAddress;

/** Body of POST /api/auth/password-reset-requests. */
public record EmailRequest(@EmailAddress String email) {

    public EmailRequest {
        email = Texts.email(email);
    }
}
