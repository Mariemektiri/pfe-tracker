package com.pfetracker.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.pfetracker.config.AppProperties;
import com.pfetracker.security.SignedLinks.Purpose;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class SignedLinksTest {

    private static final Instant NOW = Instant.parse("2026-12-16T10:00:00Z");

    private static SignedLinks linksAt(Instant now) {
        var properties = new AppProperties(
                "https://app.example.com", "local-test-only-0123456789abcdef0123", "", null, null, null);
        return new SignedLinks(properties, Clock.fixed(now, ZoneOffset.UTC));
    }

    private final SignedLinks links = linksAt(NOW);

    /** E-mails already sent by the former Next.js backend still work. These tokens are its own. */
    @Test
    void acceptsLinksCreatedByTheFormerBackend() {
        assertThat(links.isValid(Purpose.VERIFY_EMAIL,
                "ctypescript1.4102444800000.XpXNZprUrLP_pdpqENsl774ozh8mh2L8p84NeuRJJLk",
                "é+léa@example.com")).isTrue();
        assertThat(links.isValid(Purpose.RESET_PASSWORD,
                "ctypescript1.4102444800001.8E83xFRxfDxBzIDyzW5Gs7qyDJs6enJOZE049i4Dfn0",
                List.of("é+léa@example.com", "$2b$12$abc/def.", 3))).isTrue();
        assertThat(links.isValid(Purpose.RESET_PASSWORD,
                "ctypescript1.4102444800001.0Q12vAz7HlPipfrSaUdwvItbjXIxfMMv5awbtdGkbi4",
                Arrays.asList("a@example.com", null, 0))).isTrue();
    }

    @Test
    void isWorthNothingOnceAnythingChanges() {
        String token = links.create(Purpose.VERIFY_EMAIL, "cuser1234", "a@example.com");
        assertThat(links.userId(token)).contains("cuser1234");
        assertThat(links.isValid(Purpose.VERIFY_EMAIL, token, "a@example.com")).isTrue();

        assertThat(links.isValid(Purpose.VERIFY_EMAIL, token, "b@example.com")).isFalse();
        assertThat(links.isValid(Purpose.RESET_PASSWORD, token, "a@example.com")).isFalse();
        assertThat(links.isValid(Purpose.VERIFY_EMAIL, token.replace("cuser1234", "cother123"), "a@example.com"))
                .isFalse();
        String[] parts = token.split("\\.");
        String later = parts[0] + "." + (Long.parseLong(parts[1]) + 1) + "." + parts[2];
        assertThat(links.isValid(Purpose.VERIFY_EMAIL, later, "a@example.com")).isFalse();
    }

    @Test
    void expires() {
        String token = links.create(Purpose.RESET_PASSWORD, "cuser1234", "state");
        Instant end = NOW.plus(Duration.ofHours(1));
        assertThat(linksAt(end.minusMillis(1)).isValid(Purpose.RESET_PASSWORD, token, "state")).isTrue();
        assertThat(linksAt(end).isValid(Purpose.RESET_PASSWORD, token, "state")).isFalse();
    }
}
