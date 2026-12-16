package com.pfetracker.security;

import java.util.regex.Pattern;

/** Where to go after the login. Only a path of the application, never another site. */
final class SafePath {

    static final String DEFAULT = "/dashboard";

    // Browsers read "//site" and "/\site" as another site, and ignore tabs and line breaks in between.
    private static final Pattern INTERNAL = Pattern.compile("/(?!/)[^\\\\\\x00-\\x20\\x7f]{0,1999}");

    private SafePath() {
    }

    static String orDefault(String path) {
        return path != null && INTERNAL.matcher(path).matches() ? path : DEFAULT;
    }
}
