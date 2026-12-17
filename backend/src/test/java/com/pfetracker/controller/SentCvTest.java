package com.pfetracker.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import com.pfetracker.HttpTest;
import com.pfetracker.service.SentCvService;
import jakarta.servlet.http.Cookie;
import java.util.Arrays;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.JsonNode;

class SentCvTest extends HttpTest {

    private static final byte[] PDF = "%PDF-1.4 test".getBytes();

    Cookie[] session;
    String path;

    @BeforeEach
    void application() throws Exception {
        session = signUp();
        path = create("{\"company\":\"A\",\"position\":\"B\"}");
    }

    private String create(String body) throws Exception {
        String id = body(call(HttpMethod.POST, "/api/applications", body, session)).get("id").asString();
        return "/api/applications/" + id + "/cv";
    }

    private MockHttpServletResponse upload(String path, String name, byte[] pdf, Cookie[] session) throws Exception {
        return send(multipart(HttpMethod.PUT, path)
                .file(new MockMultipartFile("pdf", name, "application/pdf", pdf)).cookie(session));
    }

    private String refusal(byte[] pdf) throws Exception {
        MockHttpServletResponse response = upload(path, "cv.pdf", pdf, session);
        assertThat(response.getStatus()).isEqualTo(400);
        return body(response).get("error").get("message").asString();
    }

    @Test
    void addsReplacesAndDeletesThePdf() throws Exception {
        assertThat(upload(path, "../Été\u0007 d'Alice.pdf", PDF, session).getStatus()).isEqualTo(204);
        byte[] second = Arrays.copyOf(PDF, SentCvService.MAX_BYTES);
        assertThat(upload(path, "%22v2%22.pdf", second, session).getStatus()).isEqualTo(204);
        MockHttpServletResponse file = call(HttpMethod.GET, path, null, session);
        assertThat(file.getContentAsByteArray()).isEqualTo(second);
        assertThat(file.getHeader("Content-Disposition")).endsWith("''%22v2%22.pdf");

        assertThat(call(HttpMethod.DELETE, path, null, session).getStatus()).isEqualTo(204);
        assertThat(call(HttpMethod.GET, path, null, session).getStatus()).isEqualTo(404);
        assertThat(call(HttpMethod.DELETE, path, null, session).getStatus()).isEqualTo(404);
    }

    @Test
    void refusesAnythingThatIsNotASmallPdf() throws Exception {
        assertThat(refusal(new byte[0])).isEqualTo("Ce fichier est vide.");
        assertThat(refusal("pas un PDF".getBytes())).isEqualTo("Ce fichier n'est pas un PDF.");
        assertThat(refusal("%PD".getBytes())).isEqualTo("Ce fichier n'est pas un PDF.");
        assertThat(refusal(Arrays.copyOf(PDF, SentCvService.MAX_BYTES + 1))).isEqualTo("Ce fichier dépasse 2 Mo.");
        assertThat(send(multipart(HttpMethod.PUT, path).param("pdf", "text").cookie(session)).getStatus())
                .isEqualTo(400);
    }

    @Test
    void refusesFilesInTheDemo() throws Exception {
        Cookie[] demo = sendJson("/api/auth/demo", "{}").getCookies();
        String id = body(call(HttpMethod.GET, "/api/applications", null, demo)).get(0).get("id").asString();
        assertThat(upload("/api/applications/" + id + "/cv", "cv.pdf", PDF, demo).getStatus()).isEqualTo(403);
    }

    @Test
    void limitsTheNumberOfFiles() throws Exception {
        for (int i = 0; i < 50; i++) assertThat(upload(path, "cv.pdf", PDF, session).getStatus()).isEqualTo(204);
        assertThat(upload(path, "cv.pdf", PDF, session).getStatus()).isEqualTo(429);
    }

    @Test
    void listsTheApplicationsThatHaveAPdfOrALink() throws Exception {
        upload(path, "Été.pdf", PDF, session);
        create("{\"company\":\"Link\",\"position\":\"B\",\"cvUrl\":\"https://www.overleaf.com/project/1\"}");
        create("{\"company\":\"Nothing\",\"position\":\"B\"}");

        JsonNode list = body(call(HttpMethod.GET, "/api/sent-cvs", null, session));
        assertThat(list.size()).isEqualTo(2);
        assertThat(list.get(0).get("company").asString()).isEqualTo("Link");
        assertThat(list.get(0).get("sentCv").isNull()).isTrue();
        assertThat(list.get(0).get("cvUrl").asString()).isEqualTo("https://www.overleaf.com/project/1");
        assertThat(list.get(1).get("sentCv").get("fileName").asString()).isEqualTo("Été.pdf");
        assertThat(list.get(1).get("sentCv").get("size").asInt()).isEqualTo(PDF.length);
        assertThat(list.get(1).get("cvUrl").isNull()).isTrue();

        assertThat(call(HttpMethod.GET, "/api/sent-cvs", null, signUp()).getContentAsString()).isEqualTo("[]");
    }
}
