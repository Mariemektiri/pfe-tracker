package com.pfetracker;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** A local server that answers like the Claude API and remembers what it received. */
public class FakeClaude {

    public static final String RESULT = """
            {"notice": null,
             "highlighted": [{"skill": "Java", "cvQuote": "Java et Spring"}],
             "missing": [{"skill": "Kafka", "status": "ABSENT", "cvQuote": null, "advice": "A"}],
             "title": {"current": null, "proposal": "P", "reason": "R", "cvQuotes": ["Expert Kafka"]},
             "profile": {"current": null, "proposal": "P", "reason": "R", "cvQuotes": []},
             "questions": [{"question": "1", "advice": ""}, {"question": "2", "advice": ""},
               {"question": "3", "advice": ""}, {"question": "4", "advice": ""},
               {"question": "5", "advice": ""}, {"question": "6", "advice": ""}]}
            """;

    private final JsonMapper json = new JsonMapper();
    private final HttpServer server;
    private final List<JsonNode> requests = new CopyOnWriteArrayList<>();
    private volatile int status;
    private volatile String answer;
    private volatile Runnable meanwhile;

    FakeClaude() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(Executors.newCachedThreadPool());
        server.createContext("/v1/messages", exchange -> {
            requests.add(json.readTree(exchange.getRequestBody().readAllBytes()));
            meanwhile.run();
            byte[] body = answer.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        answers("end_turn", RESULT);
    }

    String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    void stop() {
        server.stop(0);
    }

    public void answers(String stopReason, String text) {
        status = 200;
        meanwhile = () -> { };
        answer = """
                {"id": "msg_1", "type": "message", "role": "assistant", "model": "claude-haiku-5-5-test",
                 "content": [{"type": "thinking", "thinking": "", "signature": "s"}, {"type": "text", "text": %s}],
                 "stop_reason": "%s", "stop_sequence": null, "usage": {"input_tokens": 1, "output_tokens": 1}}
                """.formatted(json.writeValueAsString(text), stopReason);
        requests.clear();
    }

    public void fails(int withStatus) {
        answers("end_turn", "");
        status = withStatus;
        answer = "{\"type\": \"error\", \"error\": {\"type\": \"api_error\", \"message\": \"CV SECRET\"}}";
    }

    /** Something that happens while the AI is thinking. */
    public void meanwhile(Runnable action) {
        meanwhile = action;
    }

    public List<JsonNode> requests() {
        return requests;
    }
}
