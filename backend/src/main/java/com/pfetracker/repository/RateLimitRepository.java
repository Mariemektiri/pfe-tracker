package com.pfetracker.repository;

import com.pfetracker.entity.RateLimit;
import java.time.Instant;
import java.util.Collection;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface RateLimitRepository extends Repository<RateLimit, String> {

    Optional<RateLimit> findByKeyAndResetAtAfter(String key, Instant now);

    /** Counts one attempt and returns the new total. A single query: simultaneous attempts all count. */
    @Query(nativeQuery = true, value = """
            INSERT INTO "RateLimit" AS r ("key", "count", "resetAt")
            VALUES (:key, 1, now() + make_interval(secs => :seconds))
            ON CONFLICT ("key") DO UPDATE SET
              "count" = CASE WHEN r."resetAt" <= now() THEN 1 ELSE r."count" + 1 END,
              "resetAt" = CASE WHEN r."resetAt" <= now() THEN EXCLUDED."resetAt" ELSE r."resetAt" END
            RETURNING r."count"
            """)
    int consume(String key, int seconds);

    @Modifying
    @Query("delete from RateLimit r where r.key = :key")
    int deleteByKey(String key);

    @Modifying
    @Query("update RateLimit r set r.count = r.count - 1 where r.key in :keys and r.count > 0")
    int giveBack(Collection<String> keys);

    @Modifying
    @Query("delete from RateLimit r where r.resetAt < :now")
    int deleteExpired(Instant now);
}
