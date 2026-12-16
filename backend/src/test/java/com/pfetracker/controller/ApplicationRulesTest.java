package com.pfetracker.controller;

import static org.assertj.core.api.Assertions.assertThat;

import com.pfetracker.HttpTest;
import jakarta.servlet.http.Cookie;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.JsonNode;

/** The rules of src/lib/data/applications.ts and interviews.ts, seen from outside. */
class ApplicationRulesTest extends HttpTest {

    private static final LocalDate TODAY = LocalDate.now(ZoneId.of("Europe/Paris"));

    Cookie[] user;

    @BeforeEach
    void signedIn() throws Exception {
        user = signUp();
    }

    private static String day(LocalDate day) {
        return day + "T00:00:00.000Z";
    }

    private JsonNode create(String fields) throws Exception {
        return body(call(HttpMethod.POST, "/api/applications",
                "{\"company\":\" A \",\"position\":\"B\"" + fields + "}", user));
    }

    private JsonNode patch(JsonNode application, String body) throws Exception {
        return body(call(HttpMethod.PATCH, path(application), body, user));
    }

    private JsonNode detail(JsonNode application) throws Exception {
        return body(call(HttpMethod.GET, path(application), null, user));
    }

    private static String path(JsonNode application) {
        return "/api/applications/" + application.get("id").asString();
    }

    private static String text(JsonNode node, String field) {
        return node.get(field).isNull() ? null : node.get(field).asString();
    }

    @Test
    void sendsTheSameFieldsAsTheNextJsApi() throws Exception {
        JsonNode created = create(",\"status\":\"APPLIED\"");
        assertThat(created.propertyNames()).containsExactly(
                "id", "userId", "company", "position", "offerUrl", "offerText", "status", "appliedAt", "followUpAt",
                "contact", "notes", "cvUrl", "createdAt", "updatedAt");
        assertThat(text(created, "company")).isEqualTo("A");

        JsonNode detail = detail(created);
        assertThat(detail.propertyNames()).endsWith("interviews", "statusChanges", "cvAnalyses", "sentCv");
        assertThat(text(detail, "updatedAt")).as("same date as in the database").isEqualTo(text(created, "updatedAt"));
        assertThat(detail.get("statusChanges")).hasSize(1);

        JsonNode list = body(call(HttpMethod.GET, "/api/applications", null, user));
        assertThat(list.get(0).propertyNames()).contains("followUpDue").doesNotContain("offerText", "notes");
    }

    @Test
    void proposesAFollowUpSevenDaysAfterApplying() throws Exception {
        JsonNode applied = create(",\"status\":\"APPLIED\"");
        assertThat(text(applied, "appliedAt")).isEqualTo(day(TODAY));
        assertThat(text(applied, "followUpAt")).isEqualTo(day(TODAY.plusDays(7)));

        assertThat(text(create(",\"status\":\"APPLIED\",\"followUpAt\":null"), "followUpAt")).isNull();
        assertThat(text(create(",\"status\":\"APPLIED\",\"appliedAt\":\"2026-03-01\""), "followUpAt"))
                .isEqualTo("2026-03-08T00:00:00.000Z");

        JsonNode moved = patch(create(""), "{\"status\":\"APPLIED\"}");
        assertThat(text(moved, "appliedAt")).isEqualTo(day(TODAY));
        assertThat(text(moved, "followUpAt")).isEqualTo(day(TODAY.plusDays(7)));
    }

    @Test
    void clearsAFollowUpThatHasBeenDone() throws Exception {
        JsonNode due = create(",\"status\":\"APPLIED\",\"followUpAt\":\"" + TODAY + "\"");
        assertThat(text(patch(due, "{\"status\":\"FOLLOWED_UP\"}"), "followUpAt")).isNull();

        JsonNode later = create(",\"status\":\"APPLIED\"");
        assertThat(text(patch(later, "{\"status\":\"FOLLOWED_UP\"}"), "followUpAt")).isNotNull();
    }

    @Test
    void recordsOnlyRealStatusChanges() throws Exception {
        JsonNode application = create("");
        patch(application, "{\"status\":\"TO_APPLY\"}");
        patch(application, "{\"notes\":\"x\"}");
        assertThat(detail(application).get("statusChanges")).hasSize(1);

        patch(application, "{\"status\":\"OFFER\"}");
        JsonNode latest = detail(application).get("statusChanges").get(0);
        assertThat(text(latest, "from")).isEqualTo("TO_APPLY");
        assertThat(text(latest, "to")).isEqualTo("OFFER");
    }

    @Test
    void patchChangesOnlyWhatIsSent() throws Exception {
        JsonNode application = create(",\"contact\":\"Alex\",\"notes\":\"Note\"");
        Thread.sleep(5);
        JsonNode patched = patch(application, "{\"contact\":\"\"}");
        assertThat(text(patched, "contact")).isNull();
        assertThat(text(patched, "notes")).isEqualTo("Note");

        JsonNode untouched = patch(application, "{}");
        assertThat(text(untouched, "updatedAt")).isGreaterThan(text(application, "updatedAt"));
        assertThat(text(detail(application), "updatedAt")).isEqualTo(text(untouched, "updatedAt"));
    }

    @Test
    void filtersAndSorts() throws Exception {
        create(",\"status\":\"APPLIED\",\"followUpAt\":\"" + TODAY + "\"");
        create(",\"status\":\"REJECTED\",\"followUpAt\":\"2026-01-01\"");
        create("");

        assertThat(statuses("")).hasSize(3);
        assertThat(statuses("?status=REJECTED")).containsExactly("REJECTED");
        assertThat(statuses("?followUpDue=true")).containsExactly("APPLIED");
        assertThat(statuses("?followUpDue=false&foo=1")).hasSize(3);
        assertThat(statuses("?sort=followUpAt_asc")).containsExactly("REJECTED", "APPLIED", "TO_APPLY");
        assertThat(statuses("?q=zzz")).isEmpty();
        for (String bad : List.of("status=NOPE", "status=", "sort=id", "followUpDue=1", "q=" + "x".repeat(201))) {
            assertThat(call(HttpMethod.GET, "/api/applications?" + bad, null, user).getStatus()).isEqualTo(400);
        }
    }

    private List<String> statuses(String query) throws Exception {
        JsonNode list = body(call(HttpMethod.GET, "/api/applications" + query, null, user));
        return StreamSupport.stream(list.spliterator(), false).map(row -> text(row, "status")).toList();
    }

    @Test
    void anInterviewMovesTheApplicationForwardOnly() throws Exception {
        JsonNode applied = create(",\"status\":\"APPLIED\"");
        addInterview(applied, "2027-01-15T10:00");
        assertThat(text(detail(applied), "status")).isEqualTo("INTERVIEW");

        JsonNode offer = create(",\"status\":\"OFFER\"");
        addInterview(offer, "2027-01-15T10:00");
        assertThat(text(detail(offer), "status")).isEqualTo("OFFER");
    }

    @Test
    void readsHoursInTheTimeZoneOfTheUser() throws Exception {
        JsonNode application = create("");
        assertThat(addInterview(application, "2027-01-15T10:00")).isEqualTo("2027-01-15T09:00:00.000Z");
        assertThat(addInterview(application, "2027-01-15T10:00:00+05:30")).isEqualTo("2027-01-15T04:30:00.000Z");
        assertThat(addInterview(application, "2027-01-15T10:00:00-05:00")).isEqualTo("2027-01-15T15:00:00.000Z");
        // Clock changes in Paris: results produced by src/lib/dates.ts.
        assertThat(addInterview(application, "2026-03-29T02:30")).isEqualTo("2026-03-29T01:30:00.000Z");
        assertThat(addInterview(application, "2026-10-25T02:30")).isEqualTo("2026-10-25T01:30:00.000Z");

        // Names that browsers accept and that Java refuses by default.
        for (String zone : List.of("asia/kolkata", "Asia/Calcutta")) {
            jdbc.update("update \"User\" set \"timeZone\" = ? where id = ?", zone, text(application, "userId"));
            assertThat(addInterview(application, "2027-01-15T10:00")).isEqualTo("2027-01-15T04:30:00.000Z");
        }
    }

    private String addInterview(JsonNode application, String date) throws Exception {
        MockHttpServletResponse response = call(HttpMethod.POST, path(application) + "/interviews",
                "{\"date\":\"" + date + "\",\"type\":\"HR\",\"mode\":\"REMOTE\"}", user);
        return text(body(response), "date");
    }

    @Test
    void explainsErrorsWithoutTechnicalDetails() throws Exception {
        MockHttpServletResponse invalid =
                call(HttpMethod.POST, "/api/applications", "{\"company\":\"\",\"position\":\"B\"}", user);
        assertThat(body(invalid).get("error").get("message").asString())
                .isEqualTo("✖ L'entreprise est obligatoire.\n  → at company");

        MockHttpServletResponse malformed = call(HttpMethod.POST, "/api/applications", "{", user);
        assertThat(malformed.getStatus()).isEqualTo(400);
        assertThat(malformed.getContentAsString()).doesNotContain("jackson", "Exception");

        String huge = "{\"notes\":\"" + "x".repeat(1_000_000) + "\"}";
        MockHttpServletResponse tooLarge = call(HttpMethod.POST, "/api/applications", huge, user);
        assertThat(tooLarge.getStatus()).isEqualTo(413);
        assertThat(body(tooLarge).get("error").get("code").asString()).isEqualTo("TOO_LARGE");

        assertThat(call(HttpMethod.PUT, "/api/applications", "{}", user).getStatus()).isEqualTo(405);
        assertThat(call(HttpMethod.GET, "/api/nope", null, user).getStatus()).isEqualTo(404);
    }
}
