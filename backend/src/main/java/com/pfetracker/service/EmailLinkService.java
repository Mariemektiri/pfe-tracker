package com.pfetracker.service;

import com.pfetracker.config.AppProperties;
import com.pfetracker.entity.User;
import com.pfetracker.mail.Email;
import com.pfetracker.mail.Mailer;
import com.pfetracker.repository.UserRepository;
import com.pfetracker.security.RateLimiter;
import com.pfetracker.security.RateLimiter.Limit;
import com.pfetracker.security.SignedLinks;
import com.pfetracker.security.SignedLinks.Purpose;
import com.pfetracker.service.ApiException.Kind;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.mail.MailException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** Confirming an address and choosing a new password, with a link received by e-mail. */
@Service
public class EmailLinkService {

    private static final Logger LOG = LoggerFactory.getLogger(EmailLinkService.class);
    private static final Duration RESEND_DELAY = Duration.ofMinutes(5);

    private final UserRepository users;
    private final SignedLinks links;
    private final Mailer mailer;
    private final RateLimiter rateLimiter;
    private final PasswordEncoder passwords;
    private final AsyncTaskExecutor executor;
    private final TransactionTemplate transaction;
    private final UserTime time;
    private final String appUrl;

    EmailLinkService(
            UserRepository users,
            SignedLinks links,
            Mailer mailer,
            RateLimiter rateLimiter,
            PasswordEncoder passwords,
            @Qualifier("mailExecutor") AsyncTaskExecutor executor,
            TransactionTemplate transaction,
            UserTime time,
            AppProperties properties) {
        this.users = users;
        this.links = links;
        this.mailer = mailer;
        this.rateLimiter = rateLimiter;
        this.passwords = passwords;
        this.executor = executor;
        this.transaction = transaction;
        this.time = time;
        this.appUrl = properties.url();
    }

    /** After a sign-up: a mail server that is slow or down does not prevent it. */
    public void sendVerificationLater(String userId) {
        later(() -> {
            try {
                sendVerification(userId);
            } catch (ApiException e) {
                LOG.warn("Confirmation after sign-up not sent ({})", userId);
            }
        });
    }

    /** Does nothing if the address is already confirmed. */
    public void sendVerification(String userId) {
        User user = users.findById(userId).orElseThrow(ApiException::notFound);
        if (user.getDemoExpiresAt() != null) {
            throw new ApiException(Kind.FORBIDDEN, "L'adresse d'une démonstration n'existe pas.");
        }
        if (user.getEmailVerified() != null) return;

        // Reserved by a single query: two simultaneous clicks send one e-mail.
        Instant now = time.now();
        if (transaction.execute(status -> users.reserveVerification(userId, now, now.minus(RESEND_DELAY))) == 0) {
            throw new ApiException(Kind.TOO_MANY_REQUESTS,
                    "Un e-mail vient d'être envoyé. Regardez dans vos indésirables, ou réessayez dans 5 minutes.");
        }
        String token = links.create(Purpose.VERIFY_EMAIL, userId, user.getEmail());
        boolean sent = send(userId, Email.withLink(
                user.getEmail(),
                "Confirmez votre adresse e-mail",
                "Un compte PFE Tracker a été créé avec cette adresse.",
                "Confirmer mon adresse",
                appUrl + "/verify-email?token=" + token,
                "24 heures",
                "Si vous n'avez pas créé ce compte, ignorez ce message : vous ne recevrez aucun rappel."));
        if (!sent) {
            transaction.execute(status -> users.releaseVerification(userId)); // Another try is possible at once.
            throw new ApiException(Kind.EMAIL_NOT_SENT, "L'e-mail n'a pas pu être envoyé. Réessayez plus tard.");
        }
    }

    /** No session is needed: the link may be opened on another device. The signature is the proof. */
    public void verify(String token) {
        User user = links.userId(token).flatMap(users::findById)
                .filter(found -> links.isValid(Purpose.VERIFY_EMAIL, token, found.getEmail()))
                .orElseThrow(EmailLinkService::invalidLink);
        transaction.execute(status -> users.confirmEmail(user.getId(), user.getEmail(), time.now()));
    }

    /** The answer is the same whether or not the account exists: otherwise it would reveal who has one. */
    public void requestPasswordReset(String email, String ip) {
        if (!rateLimiter.consume(Limit.RESET_IP, ip)) {
            throw new ApiException(Kind.TOO_MANY_REQUESTS, "Trop de demandes. Réessayez dans une heure.");
        }
        // A limit that is not announced: it only prevents someone from filling another person's mailbox.
        if (!rateLimiter.consume(Limit.RESET_EMAIL, email)) return;
        // Later: the time taken to answer must not reveal it either.
        later(() -> sendPasswordReset(email));
    }

    /** Also works for a Google account, which then gets a password: the e-mail proves who the owner is. */
    private void sendPasswordReset(String email) {
        Optional<User> found = users.findByEmail(email).filter(user -> user.getDemoExpiresAt() == null);
        if (found.isEmpty()) return;
        User user = found.get();
        String token = links.create(Purpose.RESET_PASSWORD, user.getId(), resetState(user));
        send(user.getId(), Email.withLink(
                user.getEmail(),
                "Choisissez un nouveau mot de passe",
                "Une demande de nouveau mot de passe a été faite pour ce compte.",
                "Choisir un nouveau mot de passe",
                appUrl + "/reset-password?token=" + token,
                "1 heure",
                "Si vous n'avez rien demandé, ignorez ce message : votre mot de passe ne change pas."));
    }

    /** Changes the password and signs out every device. */
    public void resetPassword(String token, String password, String ip) {
        User user = links.userId(token).flatMap(users::findById)
                .filter(found -> links.isValid(Purpose.RESET_PASSWORD, token, resetState(found)))
                .orElseThrow(EmailLinkService::invalidLink);
        String hash = passwords.encode(password);
        // The version guarantees that a link used twice at the same time works once.
        int changed = transaction.execute(status ->
                users.changePassword(user.getId(), user.getSessionVersion(), hash, time.now()));
        if (changed == 0) throw invalidLink();
        rateLimiter.clearLogin(user.getEmail(), ip); // So that the user can sign in at once.
    }

    /** A new password changes this state: the link works only once. */
    private static Object resetState(User user) {
        return Arrays.asList(user.getEmail(), user.getPasswordHash(), user.getSessionVersion());
    }

    private static ApiException invalidLink() {
        return new ApiException(Kind.INVALID_LINK, "Ce lien n'est pas valable, a expiré ou a déjà servi.");
    }

    private void later(Runnable task) {
        try {
            executor.execute(task);
        } catch (TaskRejectedException e) {
            LOG.error("Too many e-mails are waiting: one was abandoned");
        }
    }

    private boolean send(String userId, Email email) {
        if (!mailer.isConfigured()) {
            LOG.warn("E-mail not sent ({}): SMTP_HOST or EMAIL_FROM is missing", userId);
            return false;
        }
        try {
            mailer.send(email, null);
            return true;
        } catch (MailException e) {
            LOG.error("E-mail not sent ({}): {}", userId, Mailer.reason(e));
            return false;
        }
    }
}
