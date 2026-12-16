package com.pfetracker.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.pfetracker.config.AppProperties;
import com.pfetracker.entity.User;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

/** Signs and checks the JWTs. The same application does both, so one secret key is enough (HS256). */
@Service
public class TokenService {

    /** What a token is for. Checked on reading: a refresh token must not open the API. */
    public enum Use {
        ACCESS(Duration.ofMinutes(15)),
        REFRESH(Duration.ofDays(7)),
        /** The few minutes spent on Google's login page. */
        GOOGLE_LOGIN(Duration.ofMinutes(10));

        final Duration validity;

        Use(Duration validity) {
            this.validity = validity;
        }
    }

    private static final String SESSION_VERSION = "sv";
    private static final String USE = "use";

    private final SecretKey key;
    private final JwtEncoder encoder;

    TokenService(AppProperties properties) {
        // A key of its own, derived from AUTH_SECRET, which already signs other things.
        key = new SecretKeySpec(Hmac.sha256(properties.authSecret(), "jwt"), "HmacSHA256");
        encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
    }

    String issue(Use use, User user) {
        return issue(use, JwtClaimsSet.builder()
                .subject(user.getId())
                .claim(SESSION_VERSION, user.getSessionVersion()));
    }

    String issue(Use use, JwtClaimsSet.Builder claims) {
        Instant now = Instant.now();
        JwtClaimsSet all = claims.claim(USE, use.name()).issuedAt(now).expiresAt(now.plus(use.validity)).build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), all))
                .getTokenValue();
    }

    JwtDecoder decoder(Use use) {
        // HS256 only: the algorithm announced by the token is never trusted.
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new JwtTimestampValidator(Duration.ZERO),
                new JwtClaimValidator<String>(USE, use.name()::equals)));
        return decoder;
    }

    /** Empty if the token is missing, expired, forged, or made for another use. */
    public Optional<Jwt> read(Use use, String token) {
        if (token == null || token.isEmpty()) return Optional.empty();
        try {
            return Optional.of(decoder(use).decode(token));
        } catch (JwtException e) {
            return Optional.empty();
        }
    }

    /**
     * False after a logout or a password change: both increase the number stored in the database. False
     * also for a demo older than 24 hours, even if the scheduled cleanup has not deleted it yet.
     */
    public static boolean isCurrent(Jwt token, User user) {
        Number version = token.getClaim(SESSION_VERSION);
        return version != null && version.intValue() == user.getSessionVersion()
                && (user.getDemoExpiresAt() == null || user.getDemoExpiresAt().isAfter(Instant.now()));
    }
}
