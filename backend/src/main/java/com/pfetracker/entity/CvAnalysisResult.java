package com.pfetracker.entity;

import java.util.List;

/** JSON stored in "CvAnalysis"."result". Same format as src/lib/cv-analysis-result.ts. */
public record CvAnalysisResult(
        String notice,
        List<Highlighted> highlighted,
        List<Missing> missing,
        Suggestion title,
        Suggestion profile,
        List<Question> questions,
        // Extracts quoted by the AI that the code did not find in the CV.
        List<String> unknownQuotes) {

    public enum MissingStatus {
        ABSENT,
        BARELY_VISIBLE
    }

    public record Highlighted(String skill, String cvQuote) {
    }

    public record Missing(String skill, MissingStatus status, String cvQuote, String advice) {
    }

    public record Suggestion(String current, String proposal, String reason, List<String> cvQuotes) {
    }

    public record Question(String question, String advice) {
    }
}
