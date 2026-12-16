package com.pfetracker.dto.request;

import java.util.Locale;
import java.util.Optional;

/** Cleans the text before validation, as the frontend does. */
final class Texts {

    private Texts() {
    }

    /** Same characters as trim() in JavaScript, which also removes non-breaking spaces. */
    static String trim(String value) {
        if (value == null) return null;
        int start = 0;
        int end = value.length();
        while (start < end && isSpace(value.charAt(start))) start++;
        while (end > start && isSpace(value.charAt(end - 1))) end--;
        return value.substring(start, end);
    }

    static Optional<String> trim(Optional<String> value) {
        return value == null ? null : value.map(Texts::trim);
    }

    /** An empty form field means "no value". */
    static Optional<String> emptyToNull(Optional<String> value) {
        return value == null ? null : value.map(Texts::trim).filter(text -> !text.isEmpty());
    }

    /** The same address must always give the same account: "A@x.com" and "a@x.com " are one person. */
    static String email(String value) {
        return value == null ? null : trim(value).toLowerCase(Locale.ROOT);
    }

    private static boolean isSpace(char c) {
        return Character.isSpaceChar(c) || "\t\n\u000B\f\r﻿".indexOf(c) >= 0;
    }
}
