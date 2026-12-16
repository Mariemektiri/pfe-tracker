package com.pfetracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** AI analysis of a CV against an offer. Never modified. */
@Entity
public class CvAnalysis {

    @Id
    @GeneratedCuid
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "applicationId", updatable = false)
    private Application application;

    // Null if the CV has been deleted since (done by the database).
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cvVersionId")
    private CvVersion cvVersion;

    // Name of the CV on the day of the analysis.
    @Column(nullable = false, updatable = false)
    private String cvName;

    @Column(nullable = false, updatable = false)
    private String model;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, updatable = false)
    private CvAnalysisResult result;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    /** For JPA only. */
    protected CvAnalysis() {
    }

    public CvAnalysis(Application application, CvVersion cvVersion, String cvName, String model, CvAnalysisResult result) {
        this.application = application;
        this.cvVersion = cvVersion;
        this.cvName = cvName;
        this.model = model;
        this.result = result;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Timestamped.now();
    }

    public String getId() {
        return id;
    }

    public Application getApplication() {
        return application;
    }

    public CvVersion getCvVersion() {
        return cvVersion;
    }

    public String getCvName() {
        return cvName;
    }

    public String getModel() {
        return model;
    }

    public CvAnalysisResult getResult() {
        return result;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
