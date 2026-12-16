package com.pfetracker.ai;

import com.anthropic.client.AnthropicClientAsync;
import com.anthropic.client.okhttp.AnthropicOkHttpClientAsync;
import com.anthropic.core.JsonValue;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.models.messages.ContentBlockParam;
import com.anthropic.models.messages.DocumentBlockParam;
import com.anthropic.models.messages.JsonOutputFormat;
import com.anthropic.models.messages.Message;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.OutputConfig;
import com.anthropic.models.messages.StopReason;
import com.anthropic.models.messages.TextBlockParam;
import com.pfetracker.config.AppProperties;
import com.pfetracker.entity.CvAnalysisResult;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * Asks Claude to compare a CV with an offer. Sends exactly the same request as src/lib/cv-analysis.ts.
 * Neither the CV, the offer nor the answer is ever written to the log.
 */
@Component
public class CvAnalyzer {

    public record Analysis(CvAnalysisResult result, String model) {
    }

    /** The analysis did not work. The message is for the user. */
    public static class AnalysisFailed extends Exception {

        private final boolean counted;

        AnalysisFailed(String message, boolean counted) {
            super(message);
            this.counted = counted;
        }

        /** False for a technical failure: the user gets the attempt back. */
        public boolean isCounted() {
            return counted;
        }
    }

    /** Total time, retries included. */
    public static final Duration TIMEOUT = Duration.ofSeconds(170);

    public static final String TECHNICAL_ERROR =
            "Le service d'analyse ne répond pas. Réessayez dans quelques minutes : cet essai n'est pas compté.";

    private static final Logger LOG = LoggerFactory.getLogger(CvAnalyzer.class);
    private static final String MODEL = "claude-haiku-5-5";
    private static final int MAX_TOKENS = 16_000;
    private static final int QUESTIONS = 5;

    private final JsonMapper json;
    private final AnthropicClientAsync client; // Null without a key.
    private final String systemPrompt = resource("ai/system-prompt.txt").strip();
    private final OutputConfig outputConfig;

    CvAnalyzer(AppProperties properties, JsonMapper json) {
        this.json = json;
        String key = properties.anthropic().apiKey();
        client = key == null || key.isBlank() ? null : AnthropicOkHttpClientAsync.builder()
                .apiKey(key)
                .baseUrl(properties.anthropic().baseUrl())
                .timeout(TIMEOUT)
                .build();
        outputConfig = OutputConfig.builder()
                // More thinking, to respect "never invent" better.
                .effort(OutputConfig.Effort.HIGH)
                .format(JsonOutputFormat.builder().schema(schema()).build())
                .build();
    }

    private JsonOutputFormat.Schema schema() {
        Map<String, Object> schema =
                json.readValue(resource("ai/result-schema.json"), new TypeReference<Map<String, Object>>() { });
        JsonOutputFormat.Schema.Builder builder = JsonOutputFormat.Schema.builder();
        schema.forEach((name, value) -> builder.putAdditionalProperty(name, JsonValue.from(value)));
        return builder.build();
    }

    public boolean isConfigured() {
        return client != null;
    }

    /** Waits for the answer, for up to 170 seconds: never call it from a request or inside a transaction. */
    public Analysis analyze(String cv, String offer) throws AnalysisFailed {
        MessageCreateParams request = MessageCreateParams.builder()
                .model(MODEL)
                .maxTokens(MAX_TOKENS)
                .system(systemPrompt)
                .outputConfig(outputConfig)
                // Separate documents: the content of one cannot pass itself off as the other.
                .addUserMessageOfContentBlockParams(List.of(
                        document("CV de l'étudiant", cv),
                        document("Texte de l'offre", offer),
                        ContentBlockParam.ofText(
                                TextBlockParam.builder().text("Analyse ce CV face à cette offre.").build())))
                .build();
        return read(send(request));
    }

    private static ContentBlockParam document(String title, String text) {
        return ContentBlockParam.ofDocument(DocumentBlockParam.builder().title(title).textSource(text).build());
    }

    private Message send(MessageCreateParams request) throws AnalysisFailed {
        CompletableFuture<Message> answer = client.messages().create(request);
        try {
            return answer.get(TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        } catch (ExecutionException e) {
            Throwable cause = e.getCause();
            // The message of the exception may quote the request: only its class and status are logged.
            LOG.error("AI analysis: {}, status {}", cause.getClass().getSimpleName(),
                    cause instanceof AnthropicServiceException refused ? refused.statusCode() : "none");
        } catch (TimeoutException e) {
            LOG.error("AI analysis: no answer after {} seconds", TIMEOUT.toSeconds());
        } catch (InterruptedException e) {
            LOG.warn("AI analysis: interrupted, the server is stopping");
            Thread.currentThread().interrupt();
        }
        answer.cancel(true);
        throw new AnalysisFailed(TECHNICAL_ERROR, false);
    }

    private Analysis read(Message message) throws AnalysisFailed {
        StopReason reason = message.stopReason().orElse(null);
        if (StopReason.REFUSAL.equals(reason)) {
            throw new AnalysisFailed("L'IA a refusé d'analyser ces textes. Vérifiez leur contenu.", true);
        }
        String text = message.content().stream()
                .flatMap(block -> block.text().stream()).map(block -> block.text()).collect(Collectors.joining());
        Optional<CvAnalysisResult> result = StopReason.END_TURN.equals(reason) ? parse(text) : Optional.empty();
        return new Analysis(result.orElseThrow(() -> {
            LOG.error("AI analysis: unusable answer ({})", reason);
            return new AnalysisFailed(
                    "La réponse de l'IA est incomplète. Réessayez, si possible avec un texte plus court.", true);
        }), message.model().asString());
    }

    private Optional<CvAnalysisResult> parse(String text) {
        try {
            CvAnalysisResult result = json.readerFor(CvAnalysisResult.class)
                    .without(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                    // PostgreSQL refuses the null character.
                    .readValue(text.replace("\\" + "u0000", ""));
            return Optional.ofNullable(result).map(r -> new CvAnalysisResult(
                    r.notice(), r.highlighted(), r.missing(), r.title(), r.profile(),
                    r.questions().subList(0, Math.min(QUESTIONS, r.questions().size())), null));
        } catch (JacksonException e) {
            return Optional.empty();
        }
    }

    private static String resource(String path) {
        try {
            return new ClassPathResource(path).getContentAsString(StandardCharsets.UTF_8).replace("\r\n", "\n");
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @PreDestroy
    void close() {
        if (client != null) client.close();
    }
}
