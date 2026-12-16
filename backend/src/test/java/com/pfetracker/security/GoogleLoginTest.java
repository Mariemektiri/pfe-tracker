package com.pfetracker.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.pfetracker.HttpTest;
import com.pfetracker.entity.User;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Date;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.util.UriComponentsBuilder;

/** The whole Google login, with a small local server in the role of Google. Only the two addresses change. */
@Import(GoogleLoginTest.FakeGoogle.class)
@TestPropertySource(properties = {"app.google.client-id=client-id", "app.google.client-secret=client-secret"})
class GoogleLoginTest extends HttpTest {

    private static final RSAKey KEY = newKey();
    private static final RSAKey ATTACKER_KEY = newKey();
    private static final HttpServer GOOGLE = startGoogle();

    private static volatile String idToken;
    private static volatile Map<String, String> tokenRequest;

    @TestConfiguration
    static class FakeGoogle {
        @Bean
        @Primary
        ClientRegistrationRepository fakeGoogle(ClientRegistrationRepository clientRegistrations) {
            String server = "http://localhost:" + GOOGLE.getAddress().getPort();
            return new InMemoryClientRegistrationRepository(
                    ClientRegistration.withClientRegistration(clientRegistrations.findByRegistrationId("google"))
                            .tokenUri(server + "/token").jwkSetUri(server + "/keys").build());
        }
    }

    private record Start(Map<String, String> google, Cookie cookie) {
    }

    private Start start(String query) throws Exception {
        MockHttpServletResponse response = send(get("/api/auth/signin/google" + query));
        assertThat(response.getStatus()).isEqualTo(302);
        assertThat(response.getRedirectedUrl()).startsWith("https://accounts.google.com/");
        assertThat(response.getHeaders("Set-Cookie")).singleElement().asString()
                .startsWith("__Host-google_login=").contains("; Secure", "; HttpOnly", "; SameSite=Lax");
        return new Start(
                UriComponentsBuilder.fromUriString(response.getRedirectedUrl()).build().getQueryParams()
                        .toSingleValueMap().entrySet().stream()
                        .collect(Collectors.toMap(Map.Entry::getKey, e -> decode(e.getValue()))),
                response.getCookies()[0]);
    }

    private MockHttpServletResponse comeBack(Start start) throws Exception {
        return send(get("/api/auth/callback/google")
                .param("code", "the-code").param("state", start.google().get("state")).cookie(start.cookie()));
    }

    private MockHttpServletResponse signIn(String subject, String email, boolean verified) throws Exception {
        Start start = start("");
        idToken = sign(KEY, claims(start.google().get("nonce"), subject, email, verified));
        return comeBack(start);
    }

    private static void assertRefused(MockHttpServletResponse response) {
        assertThat(response.getRedirectedUrl()).startsWith("https://app.example.com/login?error=");
        assertThat(response.getCookie(AuthCookies.ACCESS)).isNull();
        assertThat(response.getCookie(AuthCookies.REFRESH)).isNull();
    }

    @Test
    void createsTheAccountAndComesBackToTheRequestedPage() throws Exception {
        String email = newEmail();
        Start start = start("?callbackUrl=/applications/new");
        assertThat(start.google()).containsEntry("redirect_uri", "https://app.example.com/api/auth/callback/google")
                .containsEntry("code_challenge_method", "S256").containsEntry("client_id", "client-id");
        idToken = sign(KEY, claims(start.google().get("nonce"), "sub-1", email.toUpperCase(), true));

        MockHttpServletResponse response = comeBack(start);

        assertThat(response.getRedirectedUrl()).isEqualTo("https://app.example.com/applications/new");
        assertThat(response.getCookie(AuthCookies.GOOGLE_LOGIN).getMaxAge()).as("cookie erased").isZero();
        assertThat(response.getCookie("JSESSIONID")).isNull();
        MockHttpServletResponse me = send(get("/api/me").cookie(response.getCookies()));
        assertThat(body(me).get("email").asString()).isEqualTo(email);
        assertThat(body(me).get("emailVerified").isNull()).isFalse();

        // PKCE: the verifier kept in the cookie matches the challenge sent to Google.
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(tokenRequest.get("code_verifier").getBytes());
        assertThat(Base64.getUrlEncoder().withoutPadding().encodeToString(hash))
                .isEqualTo(start.google().get("code_challenge"));

        // The second time, the same account is found, even with another address.
        String id = users.findByEmail(email).orElseThrow().getId();
        MockHttpServletResponse again = signIn("sub-1", "renamed@example.com", true);
        assertThat(again.getRedirectedUrl()).isEqualTo("https://app.example.com/dashboard");
        assertThat(body(send(get("/api/me").cookie(again.getCookies()))).get("id").asString()).isEqualTo(id);
        assertThat(jdbc.queryForObject(
                        "select count(*) from \"Account\" where \"userId\" = ?", Long.class, id)).isEqualTo(1);
    }

    @Test
    void neverJoinsAnExistingPasswordAccount() throws Exception {
        String email = newEmail();
        register(email);
        MockHttpServletResponse response = signIn("sub-2", email, true);
        assertRefused(response);
        assertThat(response.getRedirectedUrl()).endsWith("error=OAuthAccountNotLinked");
    }

    @Test
    void doesNotTrustAnAddressThatGoogleHasNotVerified() throws Exception {
        String email = newEmail();
        signIn("sub-3", email, false);
        User user = users.findByEmail(email).orElseThrow();
        assertThat(user.getEmailVerified()).isNull();
    }

    @Test
    void refusesAReturnThatThisBrowserDidNotStart() throws Exception {
        Start mine = start("");
        Start attacker = start("");
        idToken = sign(KEY, claims(attacker.google().get("nonce"), "sub-4", newEmail(), true));

        assertRefused(comeBack(new Start(attacker.google(), mine.cookie())));
        assertRefused(send(get("/api/auth/callback/google")
                .param("code", "the-code").param("state", attacker.google().get("state"))));
    }

    @Test
    void refusesAForgedOrReplayedIdToken() throws Exception {
        String email = newEmail();
        Start start = start("");
        idToken = sign(ATTACKER_KEY, claims(start.google().get("nonce"), "sub-5", email, true));
        assertRefused(comeBack(start));

        idToken = sign(KEY, claims("nonce-of-another-login", "sub-5", email, true));
        assertRefused(comeBack(start("")));

        Start other = start("");
        idToken = sign(KEY, new JWTClaimsSet.Builder(claims(other.google().get("nonce"), "sub-5", email, true))
                .audience("another-application").build());
        assertRefused(comeBack(other));
        assertThat(users.findByEmail(email)).isEmpty();
    }

    @Test
    void showsTheLoginPageWhenTheUserCancels() throws Exception {
        Start start = start("");
        assertRefused(send(get("/api/auth/callback/google")
                .param("error", "access_denied").param("state", start.google().get("state")).cookie(start.cookie())));
    }

    private static JWTClaimsSet claims(String nonce, String subject, String email, boolean verified) {
        Date now = new Date();
        return new JWTClaimsSet.Builder().issuer("https://accounts.google.com").audience("client-id")
                .subject(subject).claim("email", email).claim("email_verified", verified).claim("name", "Test User")
                .claim("nonce", nonce).issueTime(now).expirationTime(new Date(now.getTime() + 60_000)).build();
    }

    private static String sign(RSAKey key, JWTClaimsSet claims) throws Exception {
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("k").build(), claims);
        jwt.sign(new RSASSASigner(key));
        return jwt.serialize();
    }

    private static RSAKey newKey() {
        try {
            return new RSAKeyGenerator(2048).keyID("k").generate();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static HttpServer startGoogle() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
            server.createContext("/keys",
                    exchange -> answer(exchange, new JWKSet(KEY.toPublicJWK()).toString()));
            server.createContext("/token", exchange -> {
                String form = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                tokenRequest = Stream.of(form.split("&")).map(pair -> pair.split("=", 2))
                        .collect(Collectors.toMap(pair -> pair[0], pair -> decode(pair[1])));
                answer(exchange, "{\"access_token\":\"google-access\",\"token_type\":\"Bearer\",\"expires_in\":3600,"
                        + "\"scope\":\"openid profile email\",\"id_token\":\"" + idToken + "\"}");
            });
            server.start();
            return server;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void answer(HttpExchange exchange, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(200, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }

    private static String decode(String value) {
        return URLDecoder.decode(value, StandardCharsets.UTF_8);
    }

    @AfterAll
    static void stopGoogle() {
        GOOGLE.stop(0);
    }
}
