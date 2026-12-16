package com.pfetracker.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.pfetracker.HttpTest;
import com.pfetracker.entity.User;
import jakarta.servlet.http.Cookie;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.JsonNode;

/** Export and deletion. The demo account is used because it has data in every table. */
class AccountTest extends HttpTest {

    private MockHttpServletResponse delete(Cookie[] session, String confirmation) throws Exception {
        return call(HttpMethod.DELETE, "/api/me",
                json.writeValueAsString(java.util.Map.of("confirmation", confirmation)), session);
    }

    @Test
    void exportsEverythingExceptTheSecrets() throws Exception {
        Cookie[] demo = send(post("/api/auth/demo")).getCookies();
        String id = body(call(HttpMethod.GET, "/api/me", null, demo)).get("id").asString();
        jdbc.update("""
                insert into "Account" (id, "userId", type, provider, "providerAccountId", scope, access_token)
                values (?, ?, 'oidc', 'google', ?, 'openid', 'SECRET')
                """, "c" + id, id, "google-" + id);
        jdbc.update("update \"User\" set \"passwordHash\" = 'SECRET' where id = ?", id);

        MockHttpServletResponse response = call(HttpMethod.GET, "/api/me/export", null, demo);
        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(response.getHeader("Content-Disposition"))
                .isEqualTo("attachment; filename=\"pfe-tracker-mes-donnees.json\"");
        assertThat(response.getContentType()).isEqualTo("application/json;charset=utf-8");
        assertThat(response.getContentAsString()).doesNotContain("SECRET").doesNotContain("%PDF");

        JsonNode export = body(response);
        assertThat(new ArrayList<>(export.propertyNames()))
                .isEqualTo(List.of("exportedAt", "profile", "accounts", "cvVersions", "applications"));
        assertThat(export.get("profile").get("hasPassword").asBoolean()).isTrue();
        assertThat(export.get("accounts").size()).isEqualTo(1);
        assertThat(export.get("cvVersions").size()).isEqualTo(2);
        assertThat(export.get("applications").size()).isEqualTo(10);
        int interviews = 0;
        int changes = 0;
        int analyses = 0;
        int pdfs = 0;
        for (JsonNode application : export.get("applications")) {
            interviews += application.get("interviews").size();
            changes += application.get("statusChanges").size();
            analyses += application.get("cvAnalyses").size();
            if (!application.get("sentCv").isNull()) pdfs++;
        }
        assertThat(List.of(interviews, changes, analyses, pdfs)).isEqualTo(List.of(6, 21, 1, 2));
    }

    @Test
    void limitsTheExports() throws Exception {
        Cookie[] session = signUp();
        for (int i = 0; i < 10; i++) {
            assertThat(call(HttpMethod.GET, "/api/me/export", null, session).getStatus()).isEqualTo(200);
        }
        assertThat(call(HttpMethod.GET, "/api/me/export", null, session).getStatus()).isEqualTo(429);
    }

    @Test
    void deletesTheAccountWithThePassword() throws Exception {
        Cookie[] alice = signUp();
        Cookie[] bob = signUp();
        String id = body(call(HttpMethod.GET, "/api/me", null, alice)).get("id").asString();
        call(HttpMethod.POST, "/api/applications", "{\"company\":\"A\",\"position\":\"B\"}", alice);
        call(HttpMethod.POST, "/api/cv-versions", "{\"name\":\"A\",\"content\":\"B\"}", alice);
        assertThat(call(HttpMethod.GET, "/api/me/summary", null, alice).getContentAsString())
                .contains("\"hasPassword\":true,\"applications\":1,\"cvVersions\":1");

        MockHttpServletResponse wrong = delete(alice, "wrong password");
        assertThat(wrong.getStatus()).isEqualTo(400);
        assertThat(wrong.getContentAsString()).contains("Confirmation incorrecte.");
        assertThat(delete(alice, "").getStatus()).isEqualTo(400);
        assertThat(call(HttpMethod.GET, "/api/me", null, alice).getStatus()).isEqualTo(200);

        MockHttpServletResponse deleted = delete(alice, PASSWORD);
        assertThat(deleted.getStatus()).isEqualTo(204);
        assertThat(deleted.getCookies()).allSatisfy(cookie -> assertThat(cookie.getMaxAge()).isZero());
        assertThat(call(HttpMethod.GET, "/api/me", null, alice).getStatus()).isEqualTo(401);
        assertThat(jdbc.queryForObject("""
                select (select count(*) from "User" where id = ?) + (select count(*) from "Application" where "userId" = ?)
                  + (select count(*) from "CvVersion" where "userId" = ?)
                """, Integer.class, id, id, id)).isZero();
        assertThat(call(HttpMethod.GET, "/api/me", null, bob).getStatus()).isEqualTo(200);
    }

    @Test
    void aGoogleAccountConfirmsWithItsAddress() throws Exception {
        Cookie[] session = signUp();
        String id = body(call(HttpMethod.GET, "/api/me", null, session)).get("id").asString();
        User user = users.findById(id).orElseThrow();
        jdbc.update("update \"User\" set \"passwordHash\" = null where id = ?", id);
        assertThat(delete(session, PASSWORD).getStatus()).isEqualTo(400);
        assertThat(delete(session, " " + user.getEmail().toUpperCase() + " ").getStatus()).isEqualTo(204);
    }

    @Test
    void limitsTheAttemptsToDelete() throws Exception {
        Cookie[] session = signUp();
        for (int i = 0; i < 10; i++) assertThat(delete(session, "wrong").getStatus()).isEqualTo(400);
        assertThat(delete(session, PASSWORD).getStatus()).isEqualTo(429);
        assertThat(call(HttpMethod.GET, "/api/me", null, session).getStatus()).isEqualTo(200);
    }
}
