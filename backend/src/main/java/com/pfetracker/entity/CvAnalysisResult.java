package com.pfetracker.entity;

import static java.util.Objects.requireNonNull;

import java.util.List;

/**
 * JSON stored in "CvAnalysis"."result". Same format as src/lib/cv-analysis-result.ts. An answer of the
 * AI in which a required field is missing cannot become such an object.
 */
public record CvAnalysisResult(
        String notice, // May be null.
        List<Highlighted> highlighted,
        List<Missing> missing,
        Suggestion title,
        Suggestion profile,
        List<Question> questions,
        // Extracts quoted by the AI that the code did not find in the CV. Added by the code, not by the AI.
        List<String> unknownQuotes) {

    public CvAnalysisResult {
        highlighted = List.copyOf(highlighted);
        missing = List.copyOf(missing);
        requireNonNull(title);
        requireNonNull(profile);
        questions = List.copyOf(questions);
        unknownQuotes = unknownQuotes == null ? List.of() : List.copyOf(unknownQuotes);
    }

    public CvAnalysisResult withUnknownQuotes(List<String> quotes) {
        return new CvAnalysisResult(notice, highlighted, missing, title, profile, questions, quotes);
    }

    public enum MissingStatus {
        ABSENT,
        BARELY_VISIBLE
    }

    public record Highlighted(String skill, String cvQuote) {
        public Highlighted {
            requireNonNull(skill);
            requireNonNull(cvQuote);
        }
    }

    /** @param cvQuote null if the CV does not contain the skill */
    public record Missing(String skill, MissingStatus status, String cvQuote, String advice) {
        public Missing {
            requireNonNull(skill);
            requireNonNull(status);
            requireNonNull(advice);
        }
    }

    /** @param current null if the CV has no such text */
    public record Suggestion(String current, String proposal, String reason, List<String> cvQuotes) {
        public Suggestion {
            requireNonNull(proposal);
            requireNonNull(reason);
            cvQuotes = List.copyOf(cvQuotes);
        }
    }

    public record Question(String question, String advice) {
        public Question {
            requireNonNull(question);
            requireNonNull(advice);
        }
    }
}
