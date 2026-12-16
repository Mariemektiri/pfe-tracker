package com.pfetracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.time.Instant;

/** The PDF sent with an application: at most one, so it uses the id of the application. */
@Entity
public class SentCv {

    @Id
    private String applicationId;

    @Column(nullable = false)
    private String fileName;

    // In bytes.
    @Column(nullable = false)
    private int size;

    @Column(nullable = false)
    private byte[] pdf;

    @Column(nullable = false)
    private Instant addedAt;

    /** For JPA only. */
    protected SentCv() {
    }

    public SentCv(String applicationId, String fileName, int size, byte[] pdf, Instant addedAt) {
        this.applicationId = applicationId;
        this.fileName = fileName;
        this.size = size;
        this.pdf = pdf;
        this.addedAt = addedAt;
    }

    public String getApplicationId() {
        return applicationId;
    }

    public String getFileName() {
        return fileName;
    }

    public int getSize() {
        return size;
    }

    public byte[] getPdf() {
        return pdf;
    }

    public Instant getAddedAt() {
        return addedAt;
    }
}
