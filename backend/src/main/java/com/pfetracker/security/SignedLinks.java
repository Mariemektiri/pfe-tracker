package com.pfetracker.security;

import com.pfetracker.config.AppProperties;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.Arrays;
import java.util.Base64;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Tokens of the links sent by e-mail: user id, expiry and signature. The signature also covers a "state"
 * that is not in the link: as soon as this state changes in the database, the link is worth nothing. No
 * table of tokens is needed.
 */
@Component
public class SignedLinks {

    public enum Purpose {
        VERIFY_EMAIL("verify-email", Duration.ofHours(24)),
        RESET_PASSWORD("reset-password", Duration.ofHours(1));

        private final String key;
        private final Duration validity;

        Purpose(String key, Duration validity) {
            this.key = key;
            this.validity = validity;
        }
    }

    private static final Pattern TOKEN = Pattern.compile("([a-z0-9]{1,50})\\.(\\d{1,15})\\.([\\w-]{43})");

    private final String secret;
    private final Clock clock;
    private final JsonMapper json = new JsonMapper();

    SignedLinks(AppProperties properties, Clock clock) {
        this.secret = properties.authSecret();
        this.clock = clock;
    }

    public String create(Purpose purpose, String userId, Object state) {
        long expiresAt = clock.instant().plus(purpose.validity).toEpochMilli();
        return userId + "." + expiresAt + "." + sign(purpose, userId, expiresAt, state);
    }

    /** Not verified yet: this id is used to read the state, then {@link #isValid} decides. */
    public Optional<String> userId(String token) {
        Matcher parts = TOKEN.matcher(token);
        return parts.matches() ? Optional.of(parts.group(1)) : Optional.empty();
    }

    public boolean isValid(Purpose purpose, String token, Object state) {
        Matcher parts = TOKEN.matcher(token);
        if (!parts.matches()) return false;
        long expiresAt = Long.parseLong(parts.group(2));
        if (expiresAt <= clock.millis()) return false;
        return MessageDigest.isEqual(
                parts.group(3).getBytes(StandardCharsets.UTF_8),
                sign(purpose, parts.group(1), expiresAt, state).getBytes(StandardCharsets.UTF_8));
    }

    private String sign(Purpose purpose, String userId, long expiresAt, Object state) {
        String message = json.writeValueAsString(Arrays.asList(purpose.key, userId, expiresAt, state));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(Hmac.sha256(secret, message));
    }
}
