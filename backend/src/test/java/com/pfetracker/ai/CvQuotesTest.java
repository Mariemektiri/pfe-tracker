package com.pfetracker.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.pfetracker.entity.CvAnalysisResult;
import com.pfetracker.entity.CvAnalysisResult.Highlighted;
import com.pfetracker.entity.CvAnalysisResult.Missing;
import com.pfetracker.entity.CvAnalysisResult.MissingStatus;
import com.pfetracker.entity.CvAnalysisResult.Suggestion;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class CvQuotesTest {

    private static final String CV = """
            # Élève ingénieur
            - **Java** et Spring Boot
            * Projet « Été » : C++, JavaScript
            > L’API d'une équipe
            Durée : 2023–2024
            """;

    private static List<String> unknown(String... quotes) {
        Suggestion empty = new Suggestion(null, "", "", List.of());
        return CvQuotes.unknownIn(
                new CvAnalysisResult(
                        null, Arrays.stream(quotes).map(quote -> new Highlighted("s", quote)).toList(),
                        List.of(), empty, empty, List.of(), null),
                CV);
    }

    @Test
    void acceptsExactExtractsWhateverTheTypography() {
        assertThat(unknown(
                "Java et Spring Boot", "java ET spring boot", "L'API d'une équipe", "projet \" été \"",
                "2023-2024", "Élève ingénieur", "Spring Boot Projet", "C++")).isEmpty();
    }

    @Test
    void refusesWhatTheCvDoesNotSay() {
        assertThat(unknown("Kafka", "Java, Spring Boot", "", "  ")).containsExactly("Kafka", "Java, Spring Boot", "", "  ");
    }

    @Test
    void comparesWholeWords() {
        assertThat(unknown("Script", "C", "Jav", "ava")).containsExactly("Script", "C", "Jav", "ava");
    }

    @Test
    void checksEveryFieldThatQuotesTheCvOnce() {
        CvAnalysisResult result = new CvAnalysisResult(
                null,
                List.of(new Highlighted("s", "A1")),
                List.of(new Missing("s", MissingStatus.ABSENT, null, ""),
                        new Missing("s", MissingStatus.BARELY_VISIBLE, "B2", "")),
                new Suggestion(null, "", "", List.of("C3", "A1")),
                new Suggestion(null, "", "", List.of("D4", "Java")), List.of(), null);
        assertThat(CvQuotes.unknownIn(result, CV)).containsExactly("A1", "B2", "C3", "D4");
    }

    @Test
    void regularExpressionCharactersAreOrdinaryText() {
        assertThat(unknown(".*", "\\E.*\\Q", "Java (et")).hasSize(3);
    }
}
