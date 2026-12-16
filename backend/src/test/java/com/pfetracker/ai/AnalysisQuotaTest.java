package com.pfetracker.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pfetracker.HttpTest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

class AnalysisQuotaTest extends HttpTest {

    private static final Instant START = Instant.parse("2026-12-16T10:00:00Z");

    @Autowired DataSource dataSource;
    @Autowired TransactionTemplate transaction;
    AnalysisQuota quota;
    Instant now = START;

    @BeforeEach
    void createQuota() {
        quota = new AnalysisQuota(dataSource, new Clock() {
            @Override
            public Instant instant() {
                return now;
            }

            @Override
            public ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(ZoneId zone) {
                return this;
            }
        });
    }

    @Test
    void allowsFiveAnalysesPerDay() {
        for (int i = 0; i < 5; i++) assertThat(quota.consumeUser("alice")).isTrue();
        assertThat(quota.consumeUser("alice")).isFalse();
        assertThat(quota.consumeUser("bob")).isTrue();

        now = START.plus(Duration.ofHours(23));
        assertThat(quota.consumeUser("alice")).isFalse();
        assertThat(quota.remaining("alice"))
                .isEqualTo(new AnalysisQuota.Remaining(0, START.plus(Duration.ofHours(24))));

        now = START.plus(Duration.ofHours(24));
        assertThat(quota.remaining("alice")).isEqualTo(new AnalysisQuota.Remaining(5, null));
        assertThat(quota.consumeUser("alice")).isTrue();
    }

    @Test
    void givesAnAttemptBackButNeverMoreThanFive() {
        assertThat(quota.remaining("alice")).isEqualTo(new AnalysisQuota.Remaining(5, null));
        assertThat(jdbc.queryForObject("select count(*) from \"AnalysisQuota\"", Integer.class)).isZero();
        quota.consumeUser("alice");
        assertThat(quota.remaining("alice").remaining()).isEqualTo(4);
        quota.giveBackUser("alice");
        quota.giveBackUser("alice");
        assertThat(quota.remaining("alice").remaining()).isEqualTo(5);
    }

    @Test
    void limitsTheWholeApplication() {
        for (int i = 0; i < 200; i++) assertThat(quota.consumeTotal()).isTrue();
        assertThat(quota.consumeTotal()).isFalse();
        quota.giveBackTotal();
        assertThat(quota.consumeTotal()).isTrue();
    }

    @Test
    void simultaneousRequestsCannotExceedTheLimit() {
        AtomicInteger accepted = new AtomicInteger();
        IntStream.range(0, 20).parallel().forEach(i -> {
            if (quota.consumeUser("alice")) accepted.incrementAndGet();
        });
        assertThat(accepted).hasValue(5);
    }

    @Test
    void deletesOnlyTheCountersThatAreFullAgain() {
        quota.consumeUser("yesterday");
        quota.consumeUser("today");
        Long expiry = jdbc.queryForObject(
                "select \"expiresAt\" from \"AnalysisQuota\" where id = 'user:today'", Long.class);
        assertThat(Instant.ofEpochMilli(expiry))
                .isBetween(Instant.now().plus(Duration.ofHours(24)), Instant.now().plus(Duration.ofMinutes(1442)));
        jdbc.update("update \"AnalysisQuota\" set \"expiresAt\" = \"expiresAt\" - 25 * 3600000 where id = 'user:yesterday'");
        quota.deleteExpired();
        assertThat(jdbc.queryForList("select id from \"AnalysisQuota\"", String.class)).containsExactly("user:today");
    }

    @Test
    void refusesToRunInsideATransaction() {
        assertThatThrownBy(() -> transaction.execute(status -> quota.consumeUser("alice")))
                .isInstanceOf(IllegalStateException.class);
    }
}
