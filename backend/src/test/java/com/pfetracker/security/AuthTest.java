package com.pfetracker.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.pfetracker.HttpTest;
import com.pfetracker.entity.User;
import com.pfetracker.security.RateLimiter.Limit;
import com.pfetracker.security.TokenService.Use;
import jakarta.servlet.http.Cookie;
import java.util.Base64;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthTest extends HttpTest {

    private static final String APP = "https://app.example.com";

    @Autowired TokenService tokens;
    @Autowired PasswordEncoder passwords;
    @Autowired RateLimiter rateLimiter;
    @Autowired ClientIp clientIp;

    private MockHttpServletResponse login(String email, String password) throws Exception {
        return sendJson("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}");
    }

    private int statusOfMe(Cookie... cookies) throws Exception {
        return send(get("/api/me").cookie(cookies)).getStatus();
    }

    @Test
    void signUpOpensASessionInProtectedCookies() throws Exception {
        String email = newEmail();
        MockHttpServletResponse response = register("  " + email.toUpperCase() + " ");

        assertThat(response.getStatus()).isEqualTo(201);
        assertThat(body(response).get("email").asString()).isEqualTo(email);
        assertThat(response.getContentAsString()).doesNotContain("eyJ"); // No token in the JSON.
        assertThat(response.getHeaders("Set-Cookie")).hasSize(2).allSatisfy(cookie -> assertThat(cookie)
                .startsWith("__Host-").contains("; Path=/", "; Secure", "; HttpOnly", "; SameSite=Lax")
                .doesNotContain("Domain"));
        assertThat(response.getCookie(AuthCookies.ACCESS).getMaxAge()).isEqualTo(15 * 60);
        assertThat(response.getCookie(AuthCookies.REFRESH).getMaxAge()).isEqualTo(7 * 24 * 60 * 60);

        String hash = users.findByEmail(email).orElseThrow().getPasswordHash();
        assertThat(hash).startsWith("$2b$12$");

        MockHttpServletResponse me = send(get("/api/me").cookie(response.getCookies()));
        assertThat(body(me).get("email").asString()).isEqualTo(email);
        assertThat(me.getContentAsString()).doesNotContain(hash);
        assertThat(me.getHeader("Cache-Control")).isEqualTo("private, no-store");
    }

    @Test
    void refusesASecondAccountWithTheSameEmail() throws Exception {
        String email = newEmail();
        register(email);
        MockHttpServletResponse response = register(email.toUpperCase());
        assertThat(response.getStatus()).isEqualTo(409);
        assertThat(response.getHeaders("Set-Cookie")).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "{\"name\":\"A\",\"email\":\"weak@example.com\",\"password\":\"short\"}",
        "{\"name\":\"A\",\"email\":\"not-an-email\",\"password\":\"correct horse battery\"}",
        "{\"name\":\" \",\"email\":\"weak@example.com\",\"password\":\"correct horse battery\"}",
        "{\"name\":\"A\",\"email\":\"weak@example.com\",\"password\":\"correct horse battery\",\"sessionVersion\":5}",
        // 37 accented letters: 74 bytes.
        "{\"name\":\"A\",\"email\":\"weak@example.com\",\"password\":\"ééééééééééééééééééééééééééééééééééééé\"}",
        "{}", "{", "null"
    })
    void refusesInvalidSignUps(String body) throws Exception {
        MockHttpServletResponse response = sendJson("/api/auth/register", body);
        assertThat(response.getStatus()).isEqualTo(400);
        assertThat(response.getContentAsString()).doesNotContain("correct horse");
        assertThat(users.findByEmail("weak@example.com")).isEmpty();
    }

    @Test
    void acceptsPasswordsHashedByTheNextJsApplication() throws Exception {
        // Produced by src/lib/password.ts (bcryptjs) for "Mot de passe été 1".
        User user = new User(newEmail());
        user.setPasswordHash("$2b$12$SVMWpB6koFpYRLvi.b6qa.wqYyB1ImUS0qfbJnzc9TIxpTnDUzobe");
        users.save(user);
        assertThat(login(user.getEmail(), "Mot de passe été 1").getStatus()).isEqualTo(200);
        assertThat(login(user.getEmail(), "Mot de passe ete 1").getStatus()).isEqualTo(401);
    }

    @Test
    void givesTheSameAnswerForAWrongPasswordAndAnUnknownAccount() throws Exception {
        String email = newEmail();
        register(email);
        MockHttpServletResponse wrong = login(email, "wrong password");
        MockHttpServletResponse unknown = login("nobody@example.com", "wrong password");
        assertThat(wrong.getStatus()).isEqualTo(401);
        assertThat(unknown.getStatus()).isEqualTo(401);
        assertThat(wrong.getContentAsString()).isEqualTo(unknown.getContentAsString());
        assertThat(wrong.getHeaders("Set-Cookie")).isEmpty();
    }

    @Test
    void refusesPasswordLoginForAGoogleAccount() throws Exception {
        User user = users.save(new User(newEmail()));
        assertThat(login(user.getEmail(), "anything").getStatus()).isEqualTo(401);
    }

    @Test
    void blocksAfterTenWrongPasswords() throws Exception {
        String email = newEmail();
        register(email);
        for (int i = 0; i < 10; i++) assertThat(login(email, "wrong").getStatus()).isEqualTo(401);
        assertThat(login(email, PASSWORD).getStatus()).isEqualTo(429);
    }

    @Test
    void aSuccessfulLoginResetsTheCounter() throws Exception {
        String email = newEmail();
        register(email);
        for (int round = 0; round < 2; round++) {
            for (int i = 0; i < 9; i++) login(email, "wrong");
            assertThat(login(email, PASSWORD).getStatus()).isEqualTo(200);
        }
    }

    @Test
    void sharesItsCountersWithTheNextJsApplication() {
        // Keys produced by src/lib/rate-limit.ts with the same secret.
        assertThat(List.of(
                        rateLimiter.keyFor(Limit.LOGIN_EMAIL, "é\"<a@example.com"),
                        rateLimiter.keyFor(Limit.LOGIN_EMAIL_IP, "[\"a@example.com\",\"1.2.3.4\"]")))
                .containsExactlyInAnyOrder(
                        "IcAbjD_80w6qcsIF3yCX3LNFoOgQQVHmz3fQ7-EkMIA", "9650gyPvon6EoZnuCl-kjMoGtGGA5CacGFbDlk38NXU");
    }

    @Test
    void renewsTheSessionWithTheRefreshTokenOnly() throws Exception {
        MockHttpServletResponse signUp = register(newEmail());
        Cookie access = signUp.getCookie(AuthCookies.ACCESS);
        Cookie refresh = signUp.getCookie(AuthCookies.REFRESH);

        MockHttpServletResponse renewed = send(post("/api/auth/refresh").cookie(refresh));
        assertThat(renewed.getStatus()).isEqualTo(200);
        assertThat(statusOfMe(renewed.getCookie(AuthCookies.ACCESS))).isEqualTo(200);

        // Each token works only for its own purpose, even when renamed.
        assertThat(statusOfMe(new Cookie(AuthCookies.ACCESS, refresh.getValue()))).isEqualTo(401);
        MockHttpServletResponse refused =
                send(post("/api/auth/refresh").cookie(new Cookie(AuthCookies.REFRESH, access.getValue())));
        assertThat(refused.getStatus()).isEqualTo(401);
        assertThat(refused.getCookie(AuthCookies.REFRESH).getMaxAge()).as("cookie erased").isZero();
    }

    @Test
    void logoutStopsEveryTokenAlreadyIssued() throws Exception {
        String email = newEmail();
        Cookie[] phone = register(email).getCookies();
        Cookie[] laptop = login(email, PASSWORD).getCookies();
        assertThat(statusOfMe(phone)).isEqualTo(200);

        MockHttpServletResponse logout = send(post("/api/auth/logout").cookie(laptop));
        assertThat(logout.getStatus()).isEqualTo(204);
        assertThat(logout.getCookies()).hasSize(2).allSatisfy(cookie -> assertThat(cookie.getMaxAge()).isZero());

        // A copy of the cookies is worth nothing any more.
        assertThat(statusOfMe(laptop)).isEqualTo(401);
        assertThat(statusOfMe(phone)).isEqualTo(401);
        assertThat(send(post("/api/auth/refresh").cookie(phone)).getStatus()).isEqualTo(401);
        assertThat(login(email, PASSWORD).getStatus()).isEqualTo(200);
    }

    @Test
    void refusesForgedExpiredAndMissingTokens() throws Exception {
        Cookie access = register(newEmail()).getCookie(AuthCookies.ACCESS);
        String[] parts = access.getValue().split("\\.");
        String payload = new String(Base64.getUrlDecoder().decode(parts[1]));
        assertThat(payload).doesNotContain("@"); // Only an id: no personal data.

        Base64.Encoder base64 = Base64.getUrlEncoder().withoutPadding();
        String otherUser = base64.encodeToString(payload.replaceAll("\"sub\":\"[^\"]+", "\"sub\":\"cother").getBytes());
        String noAlgorithm = base64.encodeToString("{\"alg\":\"none\"}".getBytes());

        for (String token : List.of(
                parts[0] + "." + otherUser + "." + parts[2],
                noAlgorithm + "." + parts[1] + ".",
                "not-a-token",
                "")) {
            assertThat(statusOfMe(new Cookie(AuthCookies.ACCESS, token))).as(token).isEqualTo(401);
        }
        assertThat(send(get("/api/me")).getStatus()).isEqualTo(401);
        // A token is accepted from the cookie only.
        assertThat(send(get("/api/me").header("Authorization", "Bearer " + access.getValue())).getStatus())
                .isEqualTo(401);
        assertThat(tokens.read(Use.ACCESS, access.getValue())).isPresent();
    }

    @Test
    void anInvalidCookieDoesNotPreventLogin() throws Exception {
        String email = newEmail();
        register(email);
        MockHttpServletResponse response = sendJson("/api/auth/login",
                "{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}",
                new Cookie(AuthCookies.ACCESS, "expired"));
        assertThat(response.getStatus()).isEqualTo(200);
    }

    @Test
    void allowsTheNextJsOriginOnly() throws Exception {
        MockHttpServletResponse allowed = send(options("/api/applications")
                .header("Origin", APP).header("Access-Control-Request-Method", "PATCH")
                .header("Access-Control-Request-Headers", "content-type"));
        assertThat(allowed.getStatus()).isEqualTo(200);
        assertThat(allowed.getHeader("Access-Control-Allow-Origin")).isEqualTo(APP);
        assertThat(allowed.getHeader("Access-Control-Allow-Credentials")).isEqualTo("true");

        assertThat(send(get("/api/me").header("Origin", APP)).getHeader("Access-Control-Expose-Headers"))
                .isEqualTo("X-Total-Count");

        for (String origin : List.of(
                "https://evil.example", "https://app.example.com.evil.example", "http://app.example.com", "null")) {
            MockHttpServletResponse preflight = send(options("/api/applications")
                    .header("Origin", origin).header("Access-Control-Request-Method", "GET"));
            assertThat(preflight.getStatus()).as(origin).isEqualTo(403);
            assertThat(preflight.getHeader("Access-Control-Allow-Origin")).isNull();
        }
    }

    /** CSRF: a hostile page submits a form. Such a request has no preflight, so the server must refuse it. */
    @Test
    void refusesWritesSentByAnotherSite() throws Exception {
        Cookie[] session = signUp();
        MockHttpServletResponse attack = send(post("/api/auth/logout")
                .header("Origin", "https://evil.example").contentType(MediaType.TEXT_PLAIN).cookie(session));
        assertThat(attack.getStatus()).isEqualTo(403);
        assertThat(statusOfMe(session)).as("still signed in").isEqualTo(200);

        assertThat(send(post("/api/auth/logout").header("Origin", APP).cookie(session)).getStatus()).isEqualTo(204);
    }

    @Test
    void believesTheVisitorAddressOnlyFromNextJs() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("10.0.0.1");
        request.addHeader("X-Client-Ip", "1.2.3.4");
        assertThat(clientIp.of(request)).isEqualTo("10.0.0.1");

        request.addHeader("X-Proxy-Secret", "proxy-secret-for-tests");
        assertThat(clientIp.of(request)).isEqualTo("1.2.3.4");
    }

    @Test
    void googleLoginDoesNotExistWithoutItsIdentifiers() throws Exception {
        assertThat(send(get("/api/auth/signin/google")).getStatus()).isEqualTo(404);
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "evil", "", "/a\nb"
    })
    void neverRedirectsToAnotherSite(String path) {
        assertThat(SafePath.orDefault(path)).isEqualTo("/dashboard");
        assertThat(SafePath.orDefault("/applications/c1?tab=2")).isEqualTo("/applications/c1?tab=2");
    }
}
