package com.pfetracker.controller;

import com.pfetracker.demo.DemoService;
import com.pfetracker.dto.request.DemoRequest;
import com.pfetracker.dto.request.LoginRequest;
import com.pfetracker.dto.request.RegisterRequest;
import com.pfetracker.dto.response.ProvidersResponse;
import com.pfetracker.dto.response.SessionResponse;
import com.pfetracker.entity.User;
import com.pfetracker.security.AuthCookies;
import com.pfetracker.security.ClientIp;
import com.pfetracker.service.ApiException;
import com.pfetracker.service.AuthService;
import com.pfetracker.service.EmailLinkService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Google login has no method here: Spring Security handles it (see SecurityConfig). */
@RestController
@RequestMapping("/api/auth")
class AuthController {

    private final AuthService auth;
    private final AuthCookies cookies;
    private final ClientIp clientIp;
    private final DemoService demos;
    private final EmailLinkService emailLinks;
    private final boolean google;

    AuthController(
            AuthService auth,
            AuthCookies cookies,
            ClientIp clientIp,
            DemoService demos,
            EmailLinkService emailLinks,
            ObjectProvider<ClientRegistrationRepository> google) {
        this.auth = auth;
        this.cookies = cookies;
        this.clientIp = clientIp;
        this.demos = demos;
        this.emailLinks = emailLinks;
        this.google = google.getIfAvailable() != null;
    }

    @GetMapping("/providers")
    ProvidersResponse providers() {
        return new ProvidersResponse(google);
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    SessionResponse register(
            @Valid @RequestBody RegisterRequest body, HttpServletRequest request, HttpServletResponse response) {
        User user = auth.register(body, clientIp.of(request));
        emailLinks.sendVerificationLater(user.getId());
        return open(user, response);
    }

    @PostMapping("/login")
    SessionResponse login(
            @Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
        return open(auth.login(body, clientIp.of(request)), response);
    }

    /** A private workspace with fictional data, deleted after 24 hours. Open to everyone. */
    @PostMapping("/demo")
    @ResponseStatus(HttpStatus.CREATED)
    SessionResponse demo(
            @RequestBody(required = false) DemoRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {
        return open(demos.create(body == null ? null : body.timeZone(), clientIp.of(request)), response);
    }

    @PostMapping("/refresh")
    SessionResponse refresh(HttpServletRequest request, HttpServletResponse response) {
        try {
            return open(auth.refresh(AuthCookies.read(request, AuthCookies.REFRESH)), response);
        } catch (ApiException e) {
            cookies.clear(response);
            throw e;
        }
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request, HttpServletResponse response) {
        cookies.clear(response); // First: the browser forgets the session even if the database is down.
        auth.logout(AuthCookies.read(request, AuthCookies.REFRESH));
    }

    private SessionResponse open(User user, HttpServletResponse response) {
        cookies.write(response, user);
        return SessionResponse.from(user);
    }
}
