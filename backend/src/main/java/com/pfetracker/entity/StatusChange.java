package com.pfetracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** History: one row at creation, then one for each change of status. Never modified. */
@Entity
public class StatusChange {

    @Id
    @GeneratedCuid
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "applicationId", updatable = false)
    private Application application;

    // Null for the creation.
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    private ApplicationStatus from;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false)
    private ApplicationStatus to;

    @Column(nullable = false)
    private Instant changedAt;

    /** For JPA only. */
    protected StatusChange() {
    }

    public StatusChange(Application application, ApplicationStatus from, ApplicationStatus to) {
        this.application = application;
        this.from = from;
        this.to = to;
    }

    @PrePersist
    void onCreate() {
        if (changedAt == null) changedAt = Timestamped.now();
    }

    public String getId() {
        return id;
    }

    public Application getApplication() {
        return application;
    }

    public ApplicationStatus getFrom() {
        return from;
    }

    public ApplicationStatus getTo() {
        return to;
    }

    public Instant getChangedAt() {
        return changedAt;
    }

    public void setChangedAt(Instant changedAt) {
        this.changedAt = changedAt;
    }
}
