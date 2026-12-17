package com.pfetracker.controller;

import com.pfetracker.dto.request.EmailRequest;
import com.pfetracker.dto.request.PasswordResetRequest;
import com.pfetracker.dto.request.TokenRequest;
import com.pfetracker.security.ClientIp;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.EmailLinkService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The links sent by e-mail. All of it is public, except asking for another confirmation. */
@RestController
@ResponseStatus(HttpStatus.NO_CONTENT)
class EmailLinkController {

    private final EmailLinkService links;
    private final ClientIp clientIp;

    EmailLinkController(EmailLinkService links, ClientIp clientIp) {
        this.links = links;
        this.clientIp = clientIp;
    }

    @PostMapping("/api/me/verification-email")
    void sendVerification(@CurrentUserId String userId) {
        links.sendVerification(userId);
    }

    @PostMapping("/api/auth/email-verifications")
    void verifyEmail(@Valid @RequestBody TokenRequest body) {
        links.verify(body.token());
    }

    @PostMapping("/api/auth/password-reset-requests")
    void requestPasswordReset(@Valid @RequestBody EmailRequest body, HttpServletRequest request) {
        links.requestPasswordReset(body.email(), clientIp.of(request));
    }

    @PostMapping("/api/auth/password-resets")
    void resetPassword(@Valid @RequestBody PasswordResetRequest body, HttpServletRequest request) {
        links.resetPassword(body.token(), body.password(), clientIp.of(request));
    }
}
