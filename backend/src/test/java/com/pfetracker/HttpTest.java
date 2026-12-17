package com.pfetracker;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import com.pfetracker.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Base of the tests that send real HTTP requests through the whole application, down to PostgreSQL. */
@SpringBootTest
@AutoConfigureMockMvc
@Import({TestDatabase.class, TestServers.class})
public abstract class HttpTest {

    protected static final String PASSWORD = "correct horse battery";
    private static final AtomicInteger COUNTER = new AtomicInteger();

    @Autowired protected MockMvc mvc;
    @Autowired protected JsonMapper json;
    @Autowired protected JdbcTemplate jdbc;
    @Autowired protected UserRepository users;

    /** All the tests share one address, and would together exceed 30 sign-ups per hour. */
    @BeforeEach
    void resetRateLimits() {
        jdbc.update("delete from \"RateLimit\"");
        jdbc.update("delete from \"AnalysisQuota\"");
    }

    protected static String newEmail() {
        return "user" + COUNTER.incrementAndGet() + "@example.com";
    }

    protected MockHttpServletResponse send(RequestBuilder request) throws Exception {
        return mvc.perform(request).andReturn().getResponse();
    }

    protected MockHttpServletResponse sendJson(String path, String body, Cookie... cookies) throws Exception {
        MockHttpServletRequestBuilder request =
                post(path).contentType(MediaType.APPLICATION_JSON).content(body);
        return send(cookies.length == 0 ? request : request.cookie(cookies));
    }

    protected MockHttpServletResponse call(HttpMethod method, String path, String body, Cookie[] session)
            throws Exception {
        MockHttpServletRequestBuilder request = request(method, path).cookie(session);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(body);
        return send(request);
    }

    protected MockHttpServletResponse register(String email) throws Exception {
        return sendJson("/api/auth/register",
                "{\"name\":\"Test\",\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}");
    }

    protected Cookie[] signUp() throws Exception {
        return register(newEmail()).getCookies();
    }

    protected JsonNode body(MockHttpServletResponse response) throws Exception {
        return json.readTree(response.getContentAsByteArray());
    }
}
