package com.pfetracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

/** Creation and update dates. Prisma wrote "updatedAt" itself, so Java must do it too. */
@MappedSuperclass
public abstract class Timestamped {

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    /** The columns keep milliseconds. Java is more precise, so the two would differ. */
    static Instant now() {
        return Instant.now().truncatedTo(ChronoUnit.MILLIS);
    }

    @PrePersist
    void onCreate() {
        Instant now = now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    /**
     * To call for every update request. Hibernate writes nothing when no field has changed, but the
     * current API moves "updatedAt" even for an empty PATCH.
     */
    @PreUpdate
    public void touch() {
        updatedAt = now();
    }

    /** For the demo, whose applications look several weeks old. To call before saving. */
    public void setDates(Instant createdAt, Instant updatedAt) {
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
