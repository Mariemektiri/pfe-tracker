package com.pfetracker.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.pfetracker.HttpTest;
import com.pfetracker.service.CleanupService;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.JsonNode;

class DemoTest extends HttpTest {

    @Autowired CleanupService cleanup;

    private Cookie[] start() throws Exception {
        MockHttpServletResponse response = send(post("/api/auth/demo"));
        assertThat(response.getStatus()).isEqualTo(201);
        return response.getCookies();
    }

    private JsonNode get(String path, Cookie[] session) throws Exception {
        return body(call(HttpMethod.GET, path, null, session));
    }

    private int rows(String table, String column, String id) {
        return jdbc.queryForObject(
                "select count(*) from \"" + table + "\" where \"" + column + "\" = ?", Integer.class, id);
    }

    @Test
    void opensAPrivateWorkspaceWithFictionalData() throws Exception {
        Cookie[] demo = start();
        JsonNode me = get("/api/me", demo);
        assertThat(me.get("name").asString()).isEqualTo("Camille Exemple");
        assertThat(me.get("email").asString()).matches("demo-[0-9a-f]{32}@demo\\.invalid");
        assertThat(me.get("emailReminders").asBoolean()).isFalse();
        assertThat(Instant.parse(me.get("demoExpiresAt").asString()))
                .isBetween(Instant.now().plus(Duration.ofMinutes(1439)), Instant.now().plus(Duration.ofHours(24)));

        JsonNode applications = get("/api/applications", demo);
        assertThat(applications.size()).isEqualTo(10);
        assertThat(get("/api/cv-versions", demo).size()).isEqualTo(2);
        assertThat(get("/api/interviews", demo).get("upcoming").size()).isEqualTo(2);
        for (JsonNode application : applications) {
            if (!application.get("company").asString().equals("Bibliofiction")) continue;
            String id = application.get("id").asString();
            JsonNode detail = get("/api/applications/" + id, demo);
            assertThat(detail.get("statusChanges").size()).isEqualTo(3);
            JsonNode analysis = get("/api/applications/" + id + "/analyses/"
                    + detail.get("cvAnalyses").get(0).get("id").asString(), demo);
            assertThat(analysis.get("model").asString()).isEqualTo("exemple-de-demonstration");
            // Every extract of this handwritten example really is in the CV.
            assertThat(analysis.get("result").get("unknownQuotes").size()).isZero();
            String pdf = new String(call(HttpMethod.GET, "/api/applications/" + id + "/cv", null, demo)
                    .getContentAsByteArray(), StandardCharsets.ISO_8859_1);
            assertThat(pdf).startsWith("%PDF-1.4").contains("Élève ingénieur en informatique : React et Node.js");
            assertThat(detail.get("sentCv").get("size").asInt()).isEqualTo(pdf.length());
        }
    }

    @Test
    void eachVisitorHasTheirOwn() throws Exception {
        Cookie[] first = start();
        Cookie[] second = start();
        String id = get("/api/applications", first).get(0).get("id").asString();
        assertThat(call(HttpMethod.DELETE, "/api/applications/" + id, null, second).getStatus()).isEqualTo(404);
        assertThat(call(HttpMethod.DELETE, "/api/applications/" + id, null, first).getStatus()).isEqualTo(204);
        assertThat(get("/api/applications", second).size()).isEqualTo(10);
    }

    @Test
    void isRefusedThenDeletedAfter24Hours() throws Exception {
        Cookie[] person = signUp();
        Cookie[] current = start();
        Cookie[] old = start();
        String id = get("/api/me", old).get("id").asString();
        jdbc.update("update \"User\" set \"demoExpiresAt\" = now() at time zone 'utc' - interval '1 second' where id = ?", id);

        // Refused at once, even before the job has run, and the session cannot be renewed.
        assertThat(call(HttpMethod.GET, "/api/me", null, old).getStatus()).isEqualTo(401);
        assertThat(call(HttpMethod.POST, "/api/auth/refresh", null, old).getStatus()).isEqualTo(401);

        cleanup.run();
        assertThat(rows("User", "id", id)).isZero();
        assertThat(rows("Application", "userId", id)).isZero();
        assertThat(rows("CvVersion", "userId", id)).isZero();
        assertThat(call(HttpMethod.GET, "/api/me", null, current).getStatus()).isEqualTo(200);
        assertThat(call(HttpMethod.GET, "/api/me", null, person).getStatus()).isEqualTo(200);
    }

    @Test
    void keepsAKnownTimeZoneAndIgnoresTheOthers() throws Exception {
        for (String zone : new String[] {"Africa/Casablanca", "Mars/Olympus"}) {
            Cookie[] demo = sendJson("/api/auth/demo", "{\"timeZone\":\"" + zone + "\"}").getCookies();
            assertThat(get("/api/me", demo).get("timeZone").asString(null))
                    .isEqualTo(zone.startsWith("Africa") ? zone : null);
        }
    }

    @Test
    void limitsTheNumberOfDemosPerAddress() throws Exception {
        for (int i = 0; i < 20; i++) start();
        assertThat(send(post("/api/auth/demo")).getStatus()).isEqualTo(429);
    }
}
