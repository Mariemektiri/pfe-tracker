package com.pfetracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.time.Instant;

/** An AI analysis that runs in the background. The page reads its status until it is finished. */
@Entity
public class CvAnalysisJob {

    public enum Status {
        QUEUED,
        RUNNING,
        SUCCEEDED,
        FAILED
    }

    @Id
    @GeneratedCuid
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "applicationId", updatable = false)
    private Application application;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.QUEUED;

    // In French, for the user. Only for FAILED.
    private String error;

    // Only for SUCCEEDED.
    private String analysisId;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    private Instant finishedAt;

    /** For JPA only. */
    protected CvAnalysisJob() {
    }

    public CvAnalysisJob(Application application, Instant createdAt) {
        this.application = application;
        this.createdAt = createdAt;
    }

    public String getId() {
        return id;
    }

    public Application getApplication() {
        return application;
    }

    public Status getStatus() {
        return status;
    }

    public String getError() {
        return error;
    }

    public String getAnalysisId() {
        return analysisId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }
}
