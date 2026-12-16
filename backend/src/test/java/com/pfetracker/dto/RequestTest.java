package com.pfetracker.dto;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pfetracker.config.JsonConfig;
import com.pfetracker.dto.request.ApplicationCreateRequest;
import com.pfetracker.dto.request.ApplicationUpdateRequest;
import com.pfetracker.dto.request.CvVersionCreateRequest;
import com.pfetracker.dto.request.InterviewCreateRequest;
import jakarta.validation.Validator;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.json.JsonTest;
import org.springframework.boot.validation.autoconfigure.ValidationAutoConfiguration;
import org.springframework.context.annotation.Import;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/** The expected results were produced by running the same values through the Zod schemas of the frontend. */
@JsonTest
@Import({JsonConfig.class, ValidationAutoConfiguration.class})
class RequestTest {

    @Autowired
    JsonMapper json;

    @Autowired
    Validator validator;

    private boolean isValid(Object request) {
        return validator.validate(request).isEmpty();
    }

    private ApplicationCreateRequest application(Map<String, Object> fields) {
        Map<String, Object> body = new java.util.HashMap<>(Map.of("company", "A", "position", "B"));
        body.putAll(fields);
        return json.readValue(json.writeValueAsString(body), ApplicationCreateRequest.class);
    }

    private InterviewCreateRequest interview(String date) {
        return json.readValue(
                json.writeValueAsString(Map.of("date", date, "type", "HR", "mode", "REMOTE")),
                InterviewCreateRequest.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "https://example.com", "http://example.com/a?b=c#d", "HTTPS://Example.COM/x", "https://example.com:8080/x",
        "https://user:pw@example.com/", "https://exemple.fr/offre été", "https://école.fr/x",
        "https://example.com/[a]|b", "https://www.overleaf.com/project/123\nx", ""
    })
    void acceptsTheSameLinksAsTheFrontend(String url) {
        assertThat(isValid(application(Map.of("offerUrl", url)))).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "http://localhost:3000", "https://127.0.0.1/", "https://example", "ftp://example.com", "javascript:alert(1)",
        "example.com", "https://", "https://a_b.com", "https://exa mple.com", "https://example.com:99999/",
        "https:example.com"
    })
    void refusesTheSameLinksAsTheFrontend(String url) {
        assertThat(isValid(application(Map.of("offerUrl", url)))).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"2026-12-16", "2028-02-29", ""})
    void acceptsDays(String day) {
        assertThat(isValid(application(Map.of("appliedAt", day)))).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "2026-02-29", "1999-12-31", "2101-01-01", "2026-1-5", "2026-12-16T00:00:00.000Z", " 2026-12-16"
    })
    void refusesOtherDays(String day) {
        assertThat(isValid(application(Map.of("appliedAt", day)))).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "2027-01-15T10:00", "2027-01-15T10:00:30", "2027-01-15T10:00:30.123", "2027-01-15T10:00:30.1234567891",
        "2027-01-15T10:00:00+01:00"
    })
    void acceptsDateTimes(String date) {
        assertThat(isValid(interview(date))).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "2027-01-15T10:00Z", "2027-01-15T10:00+0100", "2027-01-15T10:00:00+01", "2027-01-15T24:00",
        "2027-02-30T10:00", "1999-01-15T10:00", "2027-01-15", "2027-01-15 10:00", "2027-01-15T10:00z", ""
    })
    void refusesOtherDateTimes(String date) {
        assertThat(isValid(interview(date))).isFalse();
    }

    @Test
    void trimsAndLimitsTexts() {
        assertThat(application(Map.of("company", " A\u00a0")).company()).isEqualTo("A");
        assertThat(isValid(application(Map.of("company", " \u00a0")))).isFalse();
        assertThat(isValid(application(Map.of("company", "x".repeat(200) + " ")))).isTrue();
        assertThat(isValid(application(Map.of("company", "x".repeat(201))))).isFalse();
        assertThat(isValid(application(Map.of("notes", "a\0b")))).isFalse();
        assertThat(isValid(new CvVersionCreateRequest("n", " "))).isFalse();
    }

    @Test
    void distinguishesAbsentErasedAndNewValues() {
        ApplicationUpdateRequest request = json.readValue(
                "{\"followUpAt\":null,\"contact\":\"\",\"notes\":\" new \"}", ApplicationUpdateRequest.class);

        assertThat(request.offerUrl()).as("absent").isNull();
        assertThat(request.followUpAt()).as("null").isEqualTo(Optional.empty());
        assertThat(request.contact()).as("empty text").isEqualTo(Optional.empty());
        assertThat(request.notes()).contains("new");
        assertThat(isValid(request)).isTrue();
    }

    @Test
    void refusesToEraseRequiredFields() {
        assertThat(isValid(json.readValue("{}", ApplicationUpdateRequest.class))).isTrue();
        assertThat(isValid(json.readValue("{\"company\":null}", ApplicationUpdateRequest.class))).isFalse();
        assertThat(isValid(json.readValue("{\"status\":null}", ApplicationUpdateRequest.class))).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "{\"userId\":\"x\"}", "{\"contact\":5}", "{\"contact\":true}", "{\"status\":\"X\"}", "{\"status\":\"\"}",
        "{\"status\":1}", "{"
    })
    void refusesUnknownFieldsAndWrongTypes(String body) {
        assertThatThrownBy(() -> json.readValue(body, ApplicationUpdateRequest.class))
                .isInstanceOf(JacksonException.class);
    }
}
