package com.pfetracker.security;

import com.pfetracker.config.AppProperties;
import com.pfetracker.repository.RateLimitRepository;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Counts the attempts in the database: a restart does not reset them, and several servers share them. */
@Service
public class RateLimiter {

    public enum Limit {
        LOGIN_IP("login-ip", 100, Duration.ofMinutes(15)),
        LOGIN_EMAIL_IP("login-email-ip", 10, Duration.ofMinutes(15)),
        LOGIN_EMAIL("login-email", 50, Duration.ofMinutes(15)),
        REGISTER_IP("register-ip", 30, Duration.ofHours(1)),
        // Each demo creates a temporary account in the database.
        DEMO_IP("demo-ip", 20, Duration.ofHours(1)),
        DEMO_TOTAL("demo-total", 500, Duration.ofHours(24)),
        RESET_IP("reset-ip", 20, Duration.ofHours(1)),
        RESET_EMAIL("reset-email", 3, Duration.ofHours(1)),
        // Per user: keeps the database from being filled with files.
        CV_UPLOAD("cv-upload", 50, Duration.ofHours(24)),
        DATA_EXPORT("data-export", 10, Duration.ofHours(1)),
        DELETE_ACCOUNT("delete-account", 10, Duration.ofMinutes(15));

        private final String key;
        private final int max;
        private final Duration period;

        Limit(String key, int max, Duration period) {
            this.key = key;
            this.max = max;
            this.period = period;
        }
    }

    private final RateLimitRepository repository;
    private final String secret;
    private final JsonMapper json = new JsonMapper();

    RateLimiter(RateLimitRepository repository, AppProperties properties) {
        this.repository = repository;
        this.secret = properties.authSecret();
    }

    /** Counts one attempt. False when the limit is exceeded. */
    @Transactional
    public boolean consume(Limit limit, String id) {
        return repository.consume(keyFor(limit, id), (int) limit.period.toSeconds()) <= limit.max;
    }

    /** The order matters: an IP address that is already blocked no longer counts against the e-mail. */
    @Transactional
    public boolean consumeLogin(String email, String ip) {
        return consume(Limit.LOGIN_IP, ip)
                && consume(Limit.LOGIN_EMAIL_IP, pair(email, ip))
                && consume(Limit.LOGIN_EMAIL, email);
    }

    /** A successful login does not bring anyone closer to the limits. */
    @Transactional
    public void forgiveLogin(String email, String ip) {
        repository.deleteByKey(keyFor(Limit.LOGIN_EMAIL_IP, pair(email, ip)));
        repository.giveBack(List.of(keyFor(Limit.LOGIN_IP, ip), keyFor(Limit.LOGIN_EMAIL, email)));
    }

    /** After a new password, the user can sign in at once. */
    @Transactional
    public void clearLogin(String email, String ip) {
        repository.deleteByKey(keyFor(Limit.LOGIN_EMAIL, email));
        repository.deleteByKey(keyFor(Limit.LOGIN_EMAIL_IP, pair(email, ip)));
    }

    private String pair(String email, String ip) {
        return json.writeValueAsString(List.of(email, ip));
    }

    /** No e-mail or IP address is stored in clear. */
    String keyFor(Limit limit, String id) {
        String message = json.writeValueAsString(List.of("rate-limit", limit.key, id));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(Hmac.sha256(secret, message));
    }
}
