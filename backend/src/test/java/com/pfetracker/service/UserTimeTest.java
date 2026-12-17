package com.pfetracker.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.pfetracker.entity.User;
import com.pfetracker.repository.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class UserTimeTest {

    /** Almost midnight in London, already tomorrow in Paris. */
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-16T23:30:00Z"), ZoneOffset.UTC);

    @Mock UserRepository users;

    private UserTime in(String timeZone) {
        User user = new User("alice@example.com");
        user.setTimeZone(timeZone);
        when(users.findById("alice")).thenReturn(Optional.of(user));
        return new UserTime(users, CLOCK);
    }

    @ParameterizedTest
    @CsvSource(nullValues = "none", value = {
        "America/New_York, 2026-12-16", "Asia/Tokyo, 2026-12-17", "none, 2026-12-17", "Not/AZone, 2026-12-17"
    })
    void todayDependsOnWhereTheUserIs(String timeZone, LocalDate expected) {
        assertThat(in(timeZone).today("alice")).isEqualTo(expected);
    }

    /** Expected values produced by the former backend: the interviews already saved depend on them. */
    @ParameterizedTest
    @CsvSource({
        "Europe/Paris, 2027-01-15T10:00, 2027-01-15T09:00:00Z", // Winter.
        "Europe/Paris, 2027-07-15T10:00, 2027-07-15T08:00:00Z", // Summer.
        "Europe/Paris, 2026-10-25T02:30, 2026-10-25T01:30:00Z", // This hour exists twice.
        "Europe/Paris, 2026-03-29T02:30, 2026-03-29T01:30:00Z", // This hour does not exist.
        "America/New_York, 2026-11-01T01:30, 2026-11-01T05:30:00Z", // Twice.
        "America/New_York, 2026-03-08T02:30, 2026-03-08T06:30:00Z" // Never.
    })
    void readsHoursInTheTimeZoneOfTheUser(String timeZone, String text, Instant expected) {
        assertThat(in(timeZone).parse("alice", text)).isEqualTo(expected);
    }

    @Test
    void anExplicitOffsetWins() {
        assertThat(new UserTime(users, CLOCK).parse("alice", "2027-01-15T10:00:00+05:30"))
                .isEqualTo("2027-01-15T04:30:00Z");
    }
}
