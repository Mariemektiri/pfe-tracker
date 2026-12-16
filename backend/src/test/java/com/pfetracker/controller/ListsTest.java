package com.pfetracker.controller;

import static org.assertj.core.api.Assertions.assertThat;

import com.pfetracker.HttpTest;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.JsonNode;

/** Pagination, history, interviews and statistics, down to PostgreSQL. */
class ListsTest extends HttpTest {

    Cookie[] user;

    @BeforeEach
    void signedIn() throws Exception {
        user = signUp();
    }

    private String create(String path, String body) throws Exception {
        MockHttpServletResponse response = call(HttpMethod.POST, path, body, user);
        assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(201);
        return body(response).get("id").asString();
    }

    private String application(String company, String fields) throws Exception {
        return create("/api/applications", "{\"company\":\"" + company + "\",\"position\":\"P\"" + fields + "}");
    }

    private void interview(String application, Instant date) throws Exception {
        create("/api/applications/" + application + "/interviews",
                "{\"date\":\"" + date + "\",\"type\":\"HR\",\"mode\":\"REMOTE\"}");
    }

    private MockHttpServletResponse read(String path) throws Exception {
        MockHttpServletResponse response = call(HttpMethod.GET, path, null, user);
        assertThat(response.getStatus()).as(path).isEqualTo(200);
        return response;
    }

    private static List<String> texts(JsonNode list, String field) {
        return StreamSupport.stream(list.spliterator(), false)
                .map(item -> item.get(field).isNull() ? "-" : item.get(field).asString()).toList();
    }

    private static String json(Instant date) {
        return date.toString().replace("Z", ".000Z");
    }

    @Test
    void pagesCoverTheWholeListOnce() throws Exception {
        for (int i = 0; i < 5; i++) application("C" + i, "");
        // Same missing date for all of them: only the id decides the order.
        String list = "/api/applications?sort=appliedAt_asc";

        MockHttpServletResponse everything = read(list);
        assertThat(everything.getHeader("X-Total-Count")).isEqualTo("5");
        List<String> paged = new ArrayList<>();
        for (int page = 1; page <= 3; page++) {
            MockHttpServletResponse response = read(list + "&size=2&page=" + page);
            assertThat(response.getHeader("X-Total-Count")).isEqualTo("5");
            paged.addAll(texts(body(response), "id"));
        }
        assertThat(paged).hasSize(5).isEqualTo(texts(body(everything), "id"));

        MockHttpServletResponse beyond = read(list + "&size=2&page=9");
        assertThat(beyond.getContentAsString()).isEqualTo("[]");
        assertThat(beyond.getHeader("X-Total-Count")).isEqualTo("5");
    }

    @Test
    void returnsEverythingWithoutParametersAndTwentyByDefaultWithAPage() throws Exception {
        for (int i = 0; i < 21; i++) application("C" + i, "");
        assertThat(body(read("/api/applications"))).hasSize(21);
        assertThat(body(read("/api/applications?page=1"))).hasSize(20);
        assertThat(body(read("/api/applications?page=2"))).hasSize(1);
    }

    @Test
    void filtersBeforeCountingThePages() throws Exception {
        for (int i = 1; i <= 3; i++) {
            application("Late", ",\"status\":\"APPLIED\",\"followUpAt\":\"2026-01-0" + i + "\"");
            application("Rejected", ",\"status\":\"REJECTED\",\"followUpAt\":\"2026-01-01\"");
            application("Later", ",\"status\":\"APPLIED\",\"followUpAt\":\"2099-01-01\"");
        }
        MockHttpServletResponse late = read("/api/applications?followUpDue=true&size=2");
        assertThat(texts(body(late), "company")).containsExactly("Late", "Late");
        assertThat(late.getHeader("X-Total-Count")).isEqualTo("3");
        assertThat(read("/api/applications?followUpDue=true&status=REJECTED").getContentAsString()).isEqualTo("[]");
        assertThat(read("/api/applications?q=late&size=1").getHeader("X-Total-Count")).isEqualTo("6");
    }

    @ParameterizedTest
    @ValueSource(strings = {"page=0", "page=-1", "page=abc", "page=99999999999", "page=2000000", "size=0", "size=101"})
    void refusesInvalidPages(String query) throws Exception {
        String application = application("A", "");
        for (String path : List.of("/api/applications", "/api/interviews",
                "/api/applications/" + application + "/interviews",
                "/api/applications/" + application + "/status-changes")) {
            MockHttpServletResponse response = call(HttpMethod.GET, path + "?" + query, null, user);
            assertThat(response.getStatus()).as(path).isEqualTo(400);
            assertThat(body(response).get("error").get("message").asString())
                    .contains("→ at " + query.split("=")[0]).doesNotContain("java", "Failed");
        }
    }

    @Test
    void readsTheHistoryLatestFirst() throws Exception {
        String id = application("A", "");
        for (String status : List.of("APPLIED", "REJECTED")) {
            Thread.sleep(5);
            call(HttpMethod.PATCH, "/api/applications/" + id, "{\"status\":\"" + status + "\"}", user);
        }
        MockHttpServletResponse history = read("/api/applications/" + id + "/status-changes");
        assertThat(texts(body(history), "to")).containsExactly("REJECTED", "APPLIED", "TO_APPLY");
        assertThat(texts(body(history), "from")).containsExactly("APPLIED", "TO_APPLY", "-");
        // The same rows as in the application itself.
        assertThat(body(history).toString())
                .isEqualTo(body(read("/api/applications/" + id)).get("statusChanges").toString());

        MockHttpServletResponse second = read("/api/applications/" + id + "/status-changes?size=1&page=2");
        assertThat(texts(body(second), "to")).containsExactly("APPLIED");
        assertThat(second.getHeader("X-Total-Count")).isEqualTo("3");
    }

    @Test
    void readsAllTheInterviewsOfTheUser() throws Exception {
        String id = application("ACME", "");
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        List<Instant> dates = List.of(
                now.plus(2, ChronoUnit.DAYS), now.minus(30, ChronoUnit.MINUTES),
                now.minus(2, ChronoUnit.HOURS), now.minus(3, ChronoUnit.DAYS));
        for (Instant date : dates) interview(id, date);

        JsonNode all = body(read("/api/interviews"));
        assertThat(all.propertyNames()).containsExactly("upcoming", "past");
        assertThat(texts(all.get("upcoming"), "date")).containsExactly(json(dates.get(1)), json(dates.get(0)));
        assertThat(texts(all.get("past"), "date")).containsExactly(json(dates.get(2)), json(dates.get(3)));

        MockHttpServletResponse second = read("/api/interviews?size=1&page=2");
        assertThat(body(second).get("upcoming")).as("never cut").hasSize(2);
        assertThat(texts(body(second).get("past"), "date")).containsExactly(json(dates.get(3)));
        assertThat(second.getHeader("X-Total-Count")).isEqualTo("2");

        JsonNode first = all.get("upcoming").get(0);
        assertThat(first.propertyNames()).containsExactly("id", "applicationId", "date", "type", "mode",
                "location", "notes", "createdAt", "updatedAt", "application");
        assertThat(first.get("application").toString())
                .isEqualTo("{\"id\":\"" + id + "\",\"company\":\"ACME\",\"position\":\"P\"}");
        assertThat(body(read("/api/interviews/" + first.get("id").asString())).toString())
                .isEqualTo(first.toString());

        MockHttpServletResponse ofApplication = read("/api/applications/" + id + "/interviews?size=3");
        assertThat(texts(body(ofApplication), "date")).containsExactly(
                json(dates.get(3)), json(dates.get(2)), json(dates.get(1)));
        assertThat(ofApplication.getHeader("X-Total-Count")).isEqualTo("4");
    }

    @Test
    void computesTheStatistics() throws Exception {
        assertThat(read("/api/me/stats").getContentAsString()).isEqualTo(
                "{\"byStatus\":{},\"total\":0,\"sent\":0,\"replied\":0,\"responseRate\":null,\"interviewed\":0}");

        application("A", "");
        application("B", ",\"status\":\"APPLIED\"");
        application("C", ",\"status\":\"FOLLOWED_UP\"");
        // Rejected after an interview: still counts as an interview obtained.
        String rejected = application("D", ",\"status\":\"APPLIED\"");
        interview(rejected, Instant.parse("2026-12-01T10:00:00Z"));
        call(HttpMethod.PATCH, "/api/applications/" + rejected, "{\"status\":\"REJECTED\"}", user);

        // 4 - 1 not sent = 3; 1 answer; 1 / 3 = 33 %.
        assertThat(read("/api/me/stats").getContentAsString()).isEqualTo(
                "{\"byStatus\":{\"TO_APPLY\":1,\"APPLIED\":1,\"FOLLOWED_UP\":1,\"REJECTED\":1},"
                + "\"total\":4,\"sent\":3,\"replied\":1,\"responseRate\":33,\"interviewed\":1}");
    }
}
