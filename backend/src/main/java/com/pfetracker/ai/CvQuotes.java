package com.pfetracker.ai;

import com.pfetracker.entity.CvAnalysisResult;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * The second protection against invented experience, after the prompt: the AI must prove what it says
 * about the CV with exact extracts, and the code checks that they exist. Same rules as
 * findUnknownQuotes in src/lib/cv-analysis-result.ts.
 */
public final class CvQuotes {

    // What \s means in JavaScript. In Java it leaves out the non-breaking spaces.
    private static final Pattern SPACES = Pattern.compile("[\\s\\p{Z}\\x{FEFF}\\x{0B}]+");
    private static final Pattern LINE_MARKERS = Pattern.compile("^[ \\t]*(#+|>|[-*+•])[ \\t]+", Pattern.MULTILINE);

    private CvQuotes() {
    }

    /** The extracts that are not in the CV. The page shows a warning for them. */
    public static List<String> unknownIn(CvAnalysisResult result, String cv) {
        String source = normalize(cv);
        return Stream.of(
                        result.highlighted().stream().map(CvAnalysisResult.Highlighted::cvQuote),
                        result.missing().stream().map(CvAnalysisResult.Missing::cvQuote).filter(Objects::nonNull),
                        result.title().cvQuotes().stream(),
                        result.profile().cvQuotes().stream())
                .flatMap(quotes -> quotes)
                .distinct()
                .filter(quote -> {
                    String text = normalize(quote);
                    return text.isEmpty() || !containsWords(source, text);
                })
                .toList();
    }

    /** Ignores Markdown, letter case, spaces and typographic variants, but no word. */
    private static String normalize(String text) {
        String result = Normalizer.normalize(text, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        result = LINE_MARKERS.matcher(result).replaceAll("");
        result = result.replaceAll("[*_`|]", "")
                .replaceAll("[’‘]", "'")
                .replaceAll("[«»“”]", "\"")
                .replaceAll("[‐-―]", "-");
        return SPACES.matcher(result).replaceAll(" ").strip();
    }

    /** Whole words: "Java" is not found in "JavaScript", nor "C" in "C++". */
    private static boolean containsWords(String source, String words) {
        return Pattern.compile("(?<![\\p{L}\\p{N}])" + Pattern.quote(words) + "(?![\\p{L}\\p{N}+#])")
                .matcher(source).find();
    }
}
