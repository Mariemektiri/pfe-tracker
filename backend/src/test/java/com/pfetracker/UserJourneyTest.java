package com.pfetracker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import jakarta.servlet.http.Cookie;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import tools.jackson.databind.JsonNode;

/** The application as a user lives it: nothing without signing in, then one application from start to finish. */
class UserJourneyTest extends HttpTest {

    @Autowired @Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping routes;

    Cookie[] session;

    private JsonNode ok(HttpMethod method, String path, String body) throws Exception {
        MockHttpServletResponse response = call(method, path, body, session);
        assertThat(response.getStatus()).as(method + " " + path + response.getContentAsString()).isBetween(200, 201);
        return body(response);
    }

    /** Reads the list of routes in Spring: a new route that is public by mistake makes this test fail. */
    @Test
    void withoutATokenEveryRouteAnswers401ExceptTheLoginOnes() throws Exception {
        Set<String> open = new TreeSet<>();
        int refused = 0;
        for (RequestMappingInfo route : routes.getHandlerMethods().keySet()) {
            for (String path : route.getPatternValues()) {
                if (!path.startsWith("/api/")) continue;
                for (RequestMethod method : route.getMethodsCondition().getMethods()) {
                    String address = path.replaceAll("\\{\\w+}", "cdoesnotexist0000");
                    MockHttpServletResponse response = send(request(method.asHttpMethod(), address));
                    if (response.getStatus() != 401) {
                        open.add(method + " " + path);
                    } else {
                        assertThat(body(response).get("error").get("code").asString()).isEqualTo("UNAUTHENTICATED");
                        refused++;
                    }
                }
            }
        }
        assertThat(open).containsExactlyInAnyOrder(
                "GET /api/auth/providers",
                "POST /api/auth/register",
                "POST /api/auth/login",
                "POST /api/auth/demo",
                "POST /api/auth/logout",
                "POST /api/auth/email-verifications",
                "POST /api/auth/password-reset-requests",
                "POST /api/auth/password-resets");
        assertThat(refused).isGreaterThan(20);
    }

    @Test
    void followsAnApplicationFromTheOfferToTheAnswer() throws Exception {
        LocalDate today = LocalDate.now(ZoneId.of("Europe/Paris"));

        // Signs up, signs out, and comes back with the password.
        String email = newEmail();
        session = register(email).getCookies();
        assertThat(call(HttpMethod.POST, "/api/auth/logout", null, session).getStatus()).isEqualTo(204);
        assertThat(call(HttpMethod.GET, "/api/applications", null, session).getStatus()).isEqualTo(401);
        session = sendJson("/api/auth/login",
                "{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}").getCookies();

        // Finds an offer: nothing has been sent, so there is no date.
        JsonNode created = ok(HttpMethod.POST, "/api/applications", "{\"company\":\"ACME\",\"position\":\"Stage\"}");
        String path = "/api/applications/" + created.get("id").asString();
        assertThat(created.get("status").asString()).isEqualTo("TO_APPLY");
        assertThat(created.get("appliedAt").isNull()).isTrue();

        // Applies: today's date is filled in, and a follow-up proposed 7 days later.
        JsonNode applied = ok(HttpMethod.PATCH, path, "{\"status\":\"APPLIED\"}");
        assertThat(applied.get("appliedAt").asString()).startsWith(today.toString());
        assertThat(applied.get("followUpAt").asString()).startsWith(today.plusDays(7).toString());

        // Gets an interview: the application moves forward on its own.
        ok(HttpMethod.POST, path + "/interviews", "{\"date\":\"" + today.plusDays(3).atTime(LocalTime.of(10, 0))
                + "\",\"type\":\"HR\",\"mode\":\"REMOTE\"}");
        assertThat(ok(HttpMethod.GET, path, null).get("status").asString()).isEqualTo("INTERVIEW");
        assertThat(ok(HttpMethod.GET, "/api/interviews", null).get("upcoming")).hasSize(1);

        // Receives an offer. An invalid status changes nothing.
        assertThat(call(HttpMethod.PATCH, path, "{\"status\":\"HIRED\"}", session).getStatus()).isEqualTo(400);
        ok(HttpMethod.PATCH, path, "{\"status\":\"OFFER\"}");

        // The history tells the whole story, latest first.
        assertThat(steps(ok(HttpMethod.GET, path + "/status-changes", null))).containsExactly(
                "INTERVIEW>OFFER", "APPLIED>INTERVIEW", "TO_APPLY>APPLIED", "null>TO_APPLY");
        assertThat(ok(HttpMethod.GET, "/api/applications?status=OFFER", null)).hasSize(1);
        assertThat(ok(HttpMethod.GET, "/api/applications?status=APPLIED", null)).isEmpty();
        assertThat(ok(HttpMethod.GET, "/api/me/stats", null).get("total").asInt()).isEqualTo(1);

        // Deletes it, with its interview.
        assertThat(call(HttpMethod.DELETE, path, null, session).getStatus()).isEqualTo(204);
        assertThat(call(HttpMethod.GET, path, null, session).getStatus()).isEqualTo(404);
        assertThat(ok(HttpMethod.GET, "/api/interviews", null).get("upcoming")).isEmpty();
    }

    private static List<String> steps(JsonNode changes) {
        return StreamSupport.stream(changes.spliterator(), false)
                .map(change -> (change.get("from").isNull() ? "null" : change.get("from").asString())
                        + ">" + change.get("to").asString())
                .toList();
    }
}
