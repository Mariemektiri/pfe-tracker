package com.pfetracker.service;

import com.pfetracker.entity.User;
import com.pfetracker.repository.UserRepository;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import org.springframework.stereotype.Service;

/** "Today" and "10:00" depend on where the user is. */
@Service
public class UserTime {

    /** Only until the time zone of the user is known. */
    public static final String DEFAULT_ZONE = "Europe/Paris";

    private static final ZoneId DEFAULT = ZoneId.of(DEFAULT_ZONE);

    private final UserRepository users;
    private final Clock clock;

    UserTime(UserRepository users, Clock clock) {
        this.users = users;
        this.clock = clock;
    }

    Instant now() {
        return clock.instant();
    }

    LocalDate today(String userId) {
        return LocalDate.now(clock.withZone(zoneOf(userId)));
    }

    /** "2026-12-20T10:00" is read in the user's time zone; with an offset, it is already exact. */
    Instant parse(String userId, String date) {
        boolean hasOffset = date.endsWith("Z") || date.indexOf('+') > 0 || date.lastIndexOf('-') > date.indexOf('T');
        Instant instant = hasOffset
                ? OffsetDateTime.parse(date).toInstant()
                : toInstant(LocalDateTime.parse(date), zoneOf(userId));
        return instant.truncatedTo(ChronoUnit.MILLIS);
    }

    /**
     * Same calculation as parseDateTimeInput in src/lib/dates.ts. Java's own rule differs for the hours
     * that exist twice, or never, when clocks change.
     */
    public static Instant toInstant(LocalDateTime local, ZoneId zone) {
        Instant asUtc = local.toInstant(ZoneOffset.UTC);
        Instant guess = asUtc.minusSeconds(zone.getRules().getOffset(asUtc).getTotalSeconds());
        return asUtc.minusSeconds(zone.getRules().getOffset(guess).getTotalSeconds());
    }

    private ZoneId zoneOf(String userId) {
        return users.findById(userId).map(User::getTimeZone).map(UserTime::zone).orElse(DEFAULT);
    }

    /** For a name received from a browser: "+01:00" is accepted by Java, but not by every browser. */
    public static boolean isKnown(String name) {
        return ZoneId.getAvailableZoneIds().contains(name);
    }

    /** Browsers accept old names ("EST") and any letter case, which Java refuses by default. */
    public static ZoneId zone(String name) {
        try {
            return ZoneId.of(name, ZoneId.SHORT_IDS);
        } catch (DateTimeException e) {
            return ZoneId.getAvailableZoneIds().stream()
                    .filter(name::equalsIgnoreCase).findFirst().map(ZoneId::of).orElse(DEFAULT);
        }
    }
}
