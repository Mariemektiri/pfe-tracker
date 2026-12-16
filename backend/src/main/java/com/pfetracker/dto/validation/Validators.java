package com.pfetracker.dto.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.net.IDN;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The rules of src/lib/schemas.ts that Java has no annotation for. Null is accepted: it is checked by @NotNull. */
final class Validators {

    private static final Pattern DAY = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    // Like Zod, an offset is accepted only when the seconds are given.
    private static final Pattern DATE_TIME = Pattern.compile(
            "(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2})(?::([0-5]\\d)(?:\\.\\d+)?(?:Z|[+-](?:[01]\\d|2[0-3]):[0-5]\\d)?)?");
    private static final Pattern URL =
            Pattern.compile("(?i)https?://(?:[^/?#@\\s]*@)?([^/?#:@\\s]+)(?::(\\d{1,5}))?(?:[/?#].*)?", Pattern.DOTALL);
    private static final Pattern DOMAIN =
            Pattern.compile("(?i)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}");

    private Validators() {
    }

    /** An absurd year such as 0000 is refused by PostgreSQL. */
    private static boolean isRealistic(int year) {
        return year >= 2000 && year <= 2100;
    }

    static final class SafeTextValidator implements ConstraintValidator<SafeText, String> {
        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            return value == null || value.indexOf('\0') < 0;
        }
    }

    static final class DayValidator implements ConstraintValidator<Day, String> {
        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            if (value == null) return true;
            if (!DAY.matcher(value).matches()) return false;
            try {
                return isRealistic(LocalDate.parse(value).getYear());
            } catch (DateTimeException e) {
                return false;
            }
        }
    }

    static final class DateTimeTextValidator implements ConstraintValidator<DateTimeText, String> {
        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            if (value == null) return true;
            Matcher matcher = DATE_TIME.matcher(value);
            if (!matcher.matches()) return false;
            try {
                return isRealistic(LocalDateTime.parse(matcher.group(1)).getYear());
            } catch (DateTimeException e) {
                return false;
            }
        }
    }

    static final class WebUrlValidator implements ConstraintValidator<WebUrl, String> {
        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            if (value == null) return true;
            Matcher matcher = URL.matcher(value);
            if (!matcher.matches()) return false;
            if (matcher.group(2) != null && Integer.parseInt(matcher.group(2)) > 65_535) return false;
            try {
                return DOMAIN.matcher(IDN.toASCII(matcher.group(1))).matches();
            } catch (IllegalArgumentException e) {
                return false;
            }
        }
    }
}
