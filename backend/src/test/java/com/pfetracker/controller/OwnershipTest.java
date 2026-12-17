package com.pfetracker.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import com.pfetracker.HttpTest;
import com.pfetracker.repository.SentCvRepository;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/** IDOR: Bob is signed in, knows the ids of Alice, and tries every route with them. */
class OwnershipTest extends HttpTest {

    private static final String INTERVIEW = "{\"date\":\"2027-01-15T10:00\",\"type\":\"HR\",\"mode\":\"REMOTE\"}";
    private static final String PDF = "%PDF-hacked";

    @Autowired SentCvRepository sentCvs;
    @Autowired TransactionTemplate transaction;
    @Autowired @Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping routes;

    Cookie[] alice;
    Cookie[] bob;
    String application;
    String interview;
    String cv;
    String job;
    String analysis;

    record Attack(HttpMethod method, String route, String id, String body) {
        String path(String analysis) {
            return route.replace("{id}", id).replace("{analysisId}", analysis);
        }
    }

    @BeforeEach
    void aliceHasData() throws Exception {
        alice = signUp();
        bob = signUp();
        application = create("/api/applications", "{\"company\":\"SecretCorp\",\"position\":\"Stage\"}");
        interview = create("/api/applications/" + application + "/interviews", INTERVIEW);
        cv = create("/api/cv-versions", "{\"name\":\"SecretCv\",\"content\":\"Secret text\"}");
        String aliceId = body(call(HttpMethod.GET, "/api/me", null, alice)).get("id").asString();
        transaction.executeWithoutResult(status -> sentCvs.save(
                application, aliceId, "Été d'Alice.pdf", 5, "%PDF-".getBytes(), Instant.now()));
        job = "cjob" + application;
        analysis = "canalysis" + application;
        jdbc.update("""
                insert into "CvAnalysis" (id, "applicationId", "cvName", model, result)
                values (?, ?, 'SecretCv', 'm', ?::jsonb)
                """, analysis, application, com.pfetracker.FakeClaude.RESULT);
        jdbc.update("""
                insert into "CvAnalysisJob" (id, "applicationId", status, "createdAt") values (?, ?, 'SUCCEEDED', now())
                """, job, application);
    }

    private String create(String path, String body) throws Exception {
        MockHttpServletResponse response = call(HttpMethod.POST, path, body, alice);
        assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(201);
        return body(response).get("id").asString();
    }

    private List<Attack> attacks() {
        return List.of(
                new Attack(HttpMethod.GET, "/api/applications/{id}", application, null),
                new Attack(HttpMethod.PATCH, "/api/applications/{id}", application, "{\"company\":\"Hacked\"}"),
                new Attack(HttpMethod.GET, "/api/applications/{id}/interviews", application, null),
                new Attack(HttpMethod.POST, "/api/applications/{id}/interviews", application, INTERVIEW),
                new Attack(HttpMethod.GET, "/api/applications/{id}/status-changes", application, null),
                new Attack(HttpMethod.GET, "/api/applications/{id}/cv", application, null),
                new Attack(HttpMethod.GET, "/api/applications/{id}/analyses/{analysisId}", application, null),
                new Attack(HttpMethod.GET, "/api/analysis-jobs/{id}", job, null),
                new Attack(HttpMethod.POST, "/api/applications/{id}/analyses", application,
                        "{\"cvVersionId\":\"" + cv + "\",\"offerText\":\"" + "Stage PFE ".repeat(20) + "\"}"),
                new Attack(HttpMethod.GET, "/api/interviews/{id}", interview, null),
                new Attack(HttpMethod.PATCH, "/api/interviews/{id}", interview, "{\"notes\":\"Hacked\"}"),
                new Attack(HttpMethod.DELETE, "/api/interviews/{id}", interview, null),
                new Attack(HttpMethod.GET, "/api/cv-versions/{id}", cv, null),
                new Attack(HttpMethod.PATCH, "/api/cv-versions/{id}", cv, "{\"name\":\"Hacked\"}"),
                new Attack(HttpMethod.DELETE, "/api/cv-versions/{id}", cv, null),
                new Attack(HttpMethod.PUT, "/api/applications/{id}/cv", application, PDF),
                new Attack(HttpMethod.DELETE, "/api/applications/{id}/cv", application, null),
                new Attack(HttpMethod.DELETE, "/api/applications/{id}", application, null));
    }

    private MockHttpServletResponse send(Attack attack, String path, Cookie[] session) throws Exception {
        if (!PDF.equals(attack.body())) return call(attack.method(), path, attack.body(), session);
        return send(multipart(attack.method(), path)
                .file(new MockMultipartFile("pdf", "hacked.pdf", "application/pdf", PDF.getBytes())).cookie(session));
    }

    @Test
    void bobGetsNotFoundEverywhere() throws Exception {
        for (Attack attack : attacks()) {
            MockHttpServletResponse stolen = send(attack, attack.path(analysis), bob);
            String missing = attack.route().replaceAll("\\{\\w+}", "cdoesnotexist0000");
            MockHttpServletResponse absent = send(attack, missing, bob);

            assertThat(stolen.getStatus()).as(attack.toString()).isEqualTo(404);
            // Exactly as if the object did not exist.
            assertThat(stolen.getContentAsString()).isEqualTo(absent.getContentAsString());
        }
        assertThat(call(HttpMethod.GET, "/api/applications", null, bob).getContentAsString()).isEqualTo("[]");
        assertThat(call(HttpMethod.GET, "/api/sent-cvs", null, bob).getContentAsString()).isEqualTo("[]");
        assertThat(call(HttpMethod.GET, "/api/cv-versions", null, bob).getContentAsString()).isEqualTo("[]");
        assertThat(call(HttpMethod.GET, "/api/interviews", null, bob).getContentAsString())
                .isEqualTo("{\"upcoming\":[],\"past\":[]}");
        assertThat(body(call(HttpMethod.GET, "/api/me/stats", null, bob)).get("total").asInt()).isZero();
    }

    /** The same requests work for the owner, in an order where the deletions come last. */
    @Test
    void aliceKeepsEverything() throws Exception {
        for (Attack attack : attacks()) send(attack, attack.path(analysis), bob);
        for (Attack attack : attacks()) {
            MockHttpServletResponse response = send(attack, attack.path(analysis), alice);
            assertThat(response.getStatus()).as(attack.toString()).isBetween(200, 204);
        }
    }

    /** Fails when someone adds a route with an id without adding it to the list of attacks. */
    @Test
    void everyRouteWithAnIdIsTested() {
        Set<String> existing = new TreeSet<>();
        for (RequestMappingInfo route : routes.getHandlerMethods().keySet()) {
            for (String path : route.getPatternValues()) {
                if (!path.contains("{")) continue;
                route.getMethodsCondition().getMethods().forEach(method -> existing.add(method + " " + path));
            }
        }
        Set<String> tested = new TreeSet<>();
        attacks().forEach(attack -> tested.add(attack.method() + " " + attack.route()));
        assertThat(tested).isEqualTo(existing);
    }

    @Test
    void nobodyCanChooseTheOwner() throws Exception {
        MockHttpServletResponse response = call(HttpMethod.POST, "/api/applications",
                "{\"company\":\"A\",\"position\":\"B\",\"userId\":\"cdoesnotexist0000\"}", bob);
        assertThat(response.getStatus()).isEqualTo(400);
    }

    @Test
    void sendsThePdfToItsOwner() throws Exception {
        MockHttpServletResponse response =
                call(HttpMethod.GET, "/api/applications/" + application + "/cv", null, alice);
        assertThat(response.getContentAsByteArray()).isEqualTo("%PDF-".getBytes());
        assertThat(response.getContentType()).isEqualTo("application/pdf");
        assertThat(response.getHeader("Content-Disposition"))
                .isEqualTo("inline; filename*=UTF-8''%C3%89t%C3%A9%20d%27Alice.pdf");
        assertThat(response.getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
        assertThat(Map.of("cache", response.getHeader("Cache-Control"))).containsValue("private, no-store");
    }
}
