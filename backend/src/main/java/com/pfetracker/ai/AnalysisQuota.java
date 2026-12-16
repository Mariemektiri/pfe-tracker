package com.pfetracker.ai;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.BucketConfiguration;
import io.github.bucket4j.TimeMeter;
import io.github.bucket4j.distributed.BucketProxy;
import io.github.bucket4j.distributed.ExpirationAfterWriteStrategy;
import io.github.bucket4j.distributed.jdbc.PrimaryKeyMapper;
import io.github.bucket4j.postgresql.Bucket4jPostgreSQL;
import io.github.bucket4j.postgresql.PostgreSQLSelectForUpdateBasedProxyManager;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * How many analyses are allowed, with Bucket4j. A bucket starts with 5 tokens, each analysis takes one,
 * and the bucket is filled again every 24 hours. The buckets are in PostgreSQL, so that a restart or a
 * second server does not reset them.
 */
@Component
public class AnalysisQuota {

    public static final int PER_USER = 5;
    /** For the whole application: limits the bill if someone creates many accounts. */
    public static final int IN_TOTAL = 200;

    /** @param resetAt null if nothing has been used */
    public record Remaining(long remaining, Instant resetAt) {
    }

    private static final Duration PERIOD = Duration.ofHours(24);
    private static final String ALL = "all";
    private static final int CLEANING_BATCH = 1000;

    private final PostgreSQLSelectForUpdateBasedProxyManager<String> buckets;
    private final JdbcClient jdbc;
    private final Clock clock;

    AnalysisQuota(DataSource dataSource, Clock clock) {
        this.clock = clock;
        jdbc = JdbcClient.create(dataSource);
        buckets = Bucket4jPostgreSQL.selectForUpdateBasedBuilder(dataSource)
                .primaryKeyMapper(PrimaryKeyMapper.STRING)
                .table("\"AnalysisQuota\"")
                .idColumn("\"id\"")
                .stateColumn("\"state\"")
                .expiresAtColumn("\"expiresAt\"")
                .clientClock(new TimeMeter() {
                    @Override
                    public long currentTimeNanos() {
                        return TimeUnit.MILLISECONDS.toNanos(clock.millis());
                    }

                    @Override
                    public boolean isWallClockBased() {
                        return true;
                    }
                })
                // A full bucket is the same as no bucket: the row can be deleted.
                .expirationAfterWrite(
                        ExpirationAfterWriteStrategy.basedOnTimeForRefillingBucketUpToMax(Duration.ofMinutes(1)))
                .build();
    }

    /** Takes one token. Simultaneous requests cannot take the same one: the row is locked. */
    public boolean consumeUser(String userId) {
        return user(userId).tryConsume(1);
    }

    public boolean consumeTotal() {
        return total().tryConsume(1);
    }

    /** For an analysis that did not take place. */
    public void giveBackUser(String userId) {
        user(userId).addTokens(1);
    }

    public void giveBackTotal() {
        total().addTokens(1);
    }

    /** Counts nothing. */
    public Remaining remaining(String userId) {
        // Asking Bucket4j would create the bucket and start the 24 hours.
        boolean exists = jdbc.sql("select exists (select 1 from \"AnalysisQuota\" where \"id\" = ?)")
                .param(keyOf(userId)).query(Boolean.class).single();
        if (!exists) return new Remaining(PER_USER, null);
        BucketProxy bucket = user(userId);
        long remaining = bucket.getAvailableTokens();
        if (remaining >= PER_USER) return new Remaining(PER_USER, null);
        long nanos = bucket.estimateAbilityToConsume(PER_USER).getNanosToWaitForRefill();
        return new Remaining(remaining, clock.instant().plusNanos(nanos));
    }

    public void deleteExpired() {
        while (buckets.removeExpired(CLEANING_BATCH) == CLEANING_BATCH) {
            // Next batch.
        }
    }

    private static String keyOf(String userId) {
        return "user:" + userId;
    }

    private BucketProxy user(String userId) {
        return bucket(keyOf(userId), PER_USER);
    }

    private BucketProxy total() {
        return bucket(ALL, IN_TOTAL);
    }

    private BucketProxy bucket(String key, int capacity) {
        // Bucket4j takes its own connection. Inside a transaction, each request would hold two, and the
        // small pool could block forever.
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Use the quota outside transactions");
        }
        return buckets.getProxy(key, () -> BucketConfiguration.builder()
                .addLimit(Bandwidth.builder().capacity(capacity).refillIntervally(capacity, PERIOD).build())
                .build());
    }
}
