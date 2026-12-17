package com.pfetracker.controller;

import static org.assertj.core.api.Assertions.assertThat;

import com.icegreen.greenmail.util.GreenMail;
import com.icegreen.greenmail.util.GreenMailUtil;
import com.pfetracker.HttpTest;
import com.pfetracker.entity.User;
import jakarta.mail.Message.RecipientType;
import jakarta.mail.internet.MimeMessage;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;

/** The links received by e-mail: confirming the address, choosing a new password. */
class EmailLinkTest extends HttpTest {

    private static final String VERIFY = "https://app.example.com/verify-email?token=";
    private static final String RESET = "https://app.example.com/reset-password?token=";

    @Autowired GreenMail mailServer;

    private List<String> emailsTo(String address) throws Exception {
        return Stream.of(mailServer.getReceivedMessages())
                .filter(message -> address.equals(recipient(message)))
                .map(message -> GreenMailUtil.getWholeMessage(message).replace("=\r\n", "").replace("=3D", "="))
                .toList();
    }

    private static String recipient(MimeMessage message) {
        try {
            return message.getRecipients(RecipientType.TO)[0].toString();
        } catch (jakarta.mail.MessagingException e) {
            throw new IllegalStateException(e);
        }
    }

    /** These e-mails leave after the answer: the test waits for them. */
    private List<String> waitForEmails(String address, int count) throws Exception {
        for (int i = 0; i < 100 && emailsTo(address).size() < count; i++) Thread.sleep(50);
        assertThat(emailsTo(address)).hasSize(count);
        return emailsTo(address);
    }

    private String tokenIn(String email, String link) {
        Matcher matcher = Pattern.compile(Pattern.quote(link) + "([\\w.-]+)").matcher(email);
        assertThat(matcher.find()).as(email).isTrue();
        return matcher.group(1);
    }

    private MockHttpServletResponse login(String email, String password) throws Exception {
        return sendJson("/api/auth/login", json.writeValueAsString(
                java.util.Map.of("email", email, "password", password)));
    }

    private MockHttpServletResponse verify(String token) throws Exception {
        return sendJson("/api/auth/email-verifications",
                json.writeValueAsString(java.util.Map.of("token", token)));
    }

    private MockHttpServletResponse reset(String token, String password) throws Exception {
        return sendJson("/api/auth/password-resets",
                json.writeValueAsString(java.util.Map.of("token", token, "password", password)));
    }

    private MockHttpServletResponse askReset(String email) throws Exception {
        return sendJson("/api/auth/password-reset-requests", "{\"email\":\"" + email + "\"}");
    }

    @Test
    void aSignUpSendsALinkThatConfirmsTheAddress() throws Exception {
        String email = newEmail();
        register(email);
        String token = tokenIn(waitForEmails(email, 1).get(0), VERIFY);
        assertThat(users.findByEmail(email).orElseThrow().getEmailVerified()).isNull();

        // Without a session: the link may be opened on a phone.
        assertThat(verify(token).getStatus()).isEqualTo(204);
        assertThat(users.findByEmail(email).orElseThrow().getEmailVerified()).isNotNull();
        assertThat(verify(token).getStatus()).as("opened twice").isEqualTo(204);
    }

    @Test
    void doesNotSendTwoConfirmationsInFiveMinutes() throws Exception {
        String email = newEmail();
        Cookie[] session = register(email).getCookies();
        waitForEmails(email, 1);
        assertThat(call(HttpMethod.POST, "/api/me/verification-email", null, session).getStatus()).isEqualTo(429);

        jdbc.update("update \"User\" set \"verificationSentAt\" = \"verificationSentAt\" - interval '6 minutes' "
                + "where email = ?", email);
        assertThat(call(HttpMethod.POST, "/api/me/verification-email", null, session).getStatus()).isEqualTo(204);
        String token = tokenIn(waitForEmails(email, 2).get(1), VERIFY);

        verify(token);
        assertThat(call(HttpMethod.POST, "/api/me/verification-email", null, session).getStatus()).isEqualTo(204);
        assertThat(emailsTo(email)).as("already confirmed: nothing to send").hasSize(2);
    }

    @Test
    void anEmailThatCannotLeaveCanBeTriedAgainAtOnce() throws Exception {
        Cookie[] session = signUp();
        String id = body(call(HttpMethod.GET, "/api/me", null, session)).get("id").asString();
        jdbc.update("update \"User\" set email = ?, \"verificationSentAt\" = null where id = ?", "broken " + id, id);
        for (int i = 0; i < 2; i++) {
            MockHttpServletResponse response = call(HttpMethod.POST, "/api/me/verification-email", null, session);
            assertThat(response.getStatus()).isEqualTo(503);
            assertThat(body(response).get("error").get("code").asString()).isEqualTo("EMAIL_NOT_SENT");
        }
    }

    @Test
    void aNewPasswordSignsOutEveryDeviceAndTheLinkWorksOnce() throws Exception {
        String email = newEmail();
        Cookie[] session = register(email).getCookies();
        waitForEmails(email, 1);
        for (int i = 0; i < 11; i++) login(email, "wrong");
        assertThat(login(email, PASSWORD).getStatus()).isEqualTo(429);

        assertThat(askReset(" " + email.toUpperCase()).getStatus()).isEqualTo(204);
        String token = tokenIn(waitForEmails(email, 2).get(1), RESET);
        assertThat(reset(token, "short").getStatus()).isEqualTo(400);
        assertThat(reset(token, "a brand new password").getStatus()).isEqualTo(204);

        assertThat(call(HttpMethod.GET, "/api/me", null, session).getStatus()).isEqualTo(401);
        assertThat(login(email, "a brand new password").getStatus()).as("no longer blocked").isEqualTo(200);
        assertThat(login(email, PASSWORD).getStatus()).isEqualTo(401);
        assertThat(users.findByEmail(email).orElseThrow().getEmailVerified()).isNotNull();

        MockHttpServletResponse again = reset(token, "another new password");
        assertThat(again.getStatus()).isEqualTo(400);
        assertThat(body(again).get("error").get("code").asString()).isEqualTo("INVALID_LINK");
    }

    @Test
    void neverSaysWhetherAnAccountExists() throws Exception {
        String email = newEmail();
        users.save(new User(email)); // Google only: it obtains a password.
        MockHttpServletResponse known = askReset(email);
        MockHttpServletResponse unknown = askReset("nobody-here@example.com");
        assertThat(known.getStatus()).isEqualTo(204);
        assertThat(unknown.getStatus()).isEqualTo(204);
        waitForEmails(email, 1);

        // Three e-mails per hour at most, without saying so.
        for (int i = 0; i < 5; i++) assertThat(askReset(email).getStatus()).isEqualTo(204);
        waitForEmails(email, 3);
        Thread.sleep(300);
        assertThat(emailsTo(email)).hasSize(3);
        assertThat(emailsTo("nobody-here@example.com")).isEmpty();
    }

    @Test
    void limitsTheRequestsOfOneAddress() throws Exception {
        for (int i = 0; i < 20; i++) assertThat(askReset("x" + i + "@example.com").getStatus()).isEqualTo(204);
        assertThat(askReset("x@example.com").getStatus()).isEqualTo(429);
    }

    @Test
    void theDemoNeverReceivesAnything() throws Exception {
        Cookie[] demo = sendJson("/api/auth/demo", "{}").getCookies();
        assertThat(call(HttpMethod.POST, "/api/me/verification-email", null, demo).getStatus()).isEqualTo(403);
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "", "x", "..", "c1.4102444800000.", "cdoesnotexist0000.4102444800000.XpXNZprUrLP_pdpqENsl774ozh8mh2L8p84NeuRJJLk",
        "c\u0000.4102444800000.XpXNZprUrLP_pdpqENsl774ozh8mh2L8p84NeuRJJLk"
    })
    void refusesInvalidLinks(String token) throws Exception {
        assertThat(verify(token).getStatus()).isEqualTo(400);
        assertThat(reset(token, "a brand new password").getStatus()).isEqualTo(400);
    }
}
