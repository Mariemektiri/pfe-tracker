package com.pfetracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Attempt counter. The key is a hash: no e-mail or IP address is stored in clear. */
@Entity
public class RateLimit {

    @Id
    private String key;

    @Column(nullable = false)
    private int count;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(nullable = false)
    private Instant resetAt;

    /** For JPA only. */
    protected RateLimit() {
    }

    public RateLimit(String key, int count, Instant resetAt) {
        this.key = key;
        this.count = count;
        this.resetAt = resetAt;
    }

    public String getKey() {
        return key;
    }

    public int getCount() {
        return count;
    }

    public Instant getResetAt() {
        return resetAt;
    }
}
