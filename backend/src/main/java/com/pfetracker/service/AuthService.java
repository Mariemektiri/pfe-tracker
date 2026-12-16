package com.pfetracker.service;

import com.pfetracker.dto.request.LoginRequest;
import com.pfetracker.dto.request.RegisterRequest;
import com.pfetracker.entity.Account;
import com.pfetracker.entity.User;
import com.pfetracker.repository.AccountRepository;
import com.pfetracker.repository.UserRepository;
import com.pfetracker.security.RateLimiter;
import com.pfetracker.security.RateLimiter.Limit;
import com.pfetracker.security.TokenService;
import com.pfetracker.security.TokenService.Use;
import com.pfetracker.service.ApiException.Kind;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Who may open a session. The cookies are written by the controller. */
@Service
public class AuthService {

    private static final String GOOGLE = "google";

    private final UserRepository users;
    private final AccountRepository accounts;
    private final PasswordEncoder passwords;
    private final RateLimiter rateLimiter;
    private final TokenService tokens;
    /** Hash of an unknown password, as slow to check as a real one. */
    private final String dummyHash;

    AuthService(
            UserRepository users,
            AccountRepository accounts,
            PasswordEncoder passwords,
            RateLimiter rateLimiter,
            TokenService tokens) {
        this.users = users;
        this.accounts = accounts;
        this.passwords = passwords;
        this.rateLimiter = rateLimiter;
        this.tokens = tokens;
        this.dummyHash = passwords.encode(java.util.UUID.randomUUID().toString());
    }

    public User register(RegisterRequest request, String ip) {
        if (!rateLimiter.consume(Limit.REGISTER_IP, ip)) {
            throw new ApiException(
                    Kind.TOO_MANY_REQUESTS, "Trop d'inscriptions depuis ce réseau. Réessayez dans une heure.");
        }
        User user = new User(request.email());
        user.setName(request.name());
        user.setPasswordHash(passwords.encode(request.password()));
        try {
            return users.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            // Decided by the unique index: two simultaneous sign-ups cannot both succeed.
            throw new ApiException(Kind.EMAIL_TAKEN, "Un compte existe déjà avec cette adresse e-mail.");
        }
    }

    public User login(LoginRequest request, String ip) {
        String email = request.email();
        // Counted before the check: simultaneous attempts do not get through.
        if (!rateLimiter.consumeLogin(email, ip)) {
            throw new ApiException(
                    Kind.TOO_MANY_REQUESTS,
                    "Trop de tentatives. Réessayez dans 15 minutes, ou choisissez un nouveau mot de passe.");
        }
        Optional<User> user = users.findByEmail(email).filter(found -> found.getPasswordHash() != null);
        // Always compared: a faster answer would reveal that the address has no account.
        boolean matches = passwords.matches(request.password(), user.map(User::getPasswordHash).orElse(dummyHash));
        if (user.isEmpty() || !matches) {
            throw new ApiException(Kind.INVALID_CREDENTIALS, "E-mail ou mot de passe incorrect.");
        }
        rateLimiter.forgiveLogin(email, ip);
        return user.get();
    }

    /** The refresh token is worth something only if its user still exists and has not logged out since. */
    public User refresh(String refreshToken) {
        return sessionOwner(refreshToken)
                .orElseThrow(() -> new ApiException(Kind.UNAUTHENTICATED, "Connexion requise."));
    }

    /** Signs out every device: all the tokens already issued stop working. */
    @Transactional
    public void logout(String refreshToken) {
        sessionOwner(refreshToken).ifPresent(user -> users.endAllSessions(user.getId(), Instant.now()));
    }

    private Optional<User> sessionOwner(String refreshToken) {
        Optional<Jwt> token = tokens.read(Use.REFRESH, refreshToken);
        return token.flatMap(jwt -> users.findById(jwt.getSubject()))
                .filter(user -> TokenService.isCurrent(token.get(), user));
    }

    /** Finds or creates the user of a Google identity already verified by Spring Security. */
    @Transactional
    public User signInWithGoogle(OidcIdToken google) {
        String email = google.getEmail().toLowerCase(Locale.ROOT);
        boolean verified = Boolean.TRUE.equals(google.getEmailVerified());

        // "sub" identifies the Google account for life; the e-mail address may change.
        Optional<Account> account = accounts.findByProviderAndProviderAccountId(GOOGLE, google.getSubject());
        User user;
        if (account.isPresent()) {
            user = users.findById(account.get().getUserId()).orElseThrow();
        } else {
            // Never linked automatically: someone could have created this account with an address that
            // is not theirs, and would then share the account of its real owner.
            if (users.findByEmail(email).isPresent()) {
                throw new OAuth2AuthenticationException(new OAuth2Error("OAuthAccountNotLinked"));
            }
            user = new User(email);
            user.setName(google.getFullName());
            user.setImage(google.getPicture());
            user = users.save(user);
            accounts.save(new Account(user.getId(), "oidc", GOOGLE, google.getSubject()));
        }
        if (verified && user.getEmailVerified() == null && user.getEmail().equals(email)) {
            user.setEmailVerified(Instant.now());
        }
        return user;
    }
}
