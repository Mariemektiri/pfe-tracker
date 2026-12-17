package com.pfetracker.controller;

import static org.assertj.core.api.Assertions.assertThat;

import com.pfetracker.HttpTest;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.JsonNode;

class SettingsTest extends HttpTest {

    Cookie[] session;

    @BeforeEach
    void user() throws Exception {
        session = signUp();
    }

    private JsonNode me() throws Exception {
        return body(call(HttpMethod.GET, "/api/me", null, session));
    }

    private int detect(String timeZone) throws Exception {
        return call(HttpMethod.PUT, "/api/me/detected-time-zone",
                "{\"timeZone\":\"" + timeZone + "\"}", session).getStatus();
    }

    @Test
    void changesOnlyTheGivenFields() throws Exception {
        MockHttpServletResponse response =
                call(HttpMethod.PATCH, "/api/me", "{\"timeZone\":\"America/Montreal\"}", session);
        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(me().get("timeZone").asString()).isEqualTo("America/Montreal");
        assertThat(me().get("emailReminders").asBoolean()).isTrue();

        call(HttpMethod.PATCH, "/api/me", "{\"emailReminders\":false}", session);
        assertThat(me().get("timeZone").asString()).isEqualTo("America/Montreal");
        assertThat(me().get("emailReminders").asBoolean()).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "{\"timeZone\":\"Mars/Base\"}", "{\"timeZone\":\"+01:00\"}", "{\"timeZone\":null}",
        "{\"emailReminders\":null}", "{\"emailReminders\":\"true\"}", "{\"emailReminders\":1}",
        "{\"email\":\"other@example.com\"}", "{\"emailVerified\":\"2026-01-01T00:00:00Z\"}"
    })
    void refusesAnythingElse(String body) throws Exception {
        String before = me().toString();
        assertThat(call(HttpMethod.PATCH, "/api/me", body, session).getStatus()).isEqualTo(400);
        assertThat(me().toString()).isEqualTo(before);
    }

    @Test
    void theDetectedTimeZoneNeverReplacesAChoice() throws Exception {
        assertThat(detect("Mars/Base")).isEqualTo(400);
        assertThat(detect("Asia/Tokyo")).isEqualTo(204);
        assertThat(detect("Europe/Madrid")).isEqualTo(204);
        assertThat(me().get("timeZone").asString()).isEqualTo("Asia/Tokyo");
    }

    @Test
    void saysWhichLoginsAreConfigured() throws Exception {
        MockHttpServletResponse response = call(HttpMethod.GET, "/api/auth/providers", null, session);
        assertThat(response.getContentAsString()).isEqualTo("{\"google\":false}");
    }
}
