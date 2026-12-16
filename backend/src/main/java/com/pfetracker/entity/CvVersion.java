package com.pfetracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import org.hibernate.annotations.DynamicUpdate;

/** A CV saved as text (Markdown). */
@Entity
@DynamicUpdate // Writes only the changed columns: two simultaneous requests do not undo each other.
public class CvVersion extends Timestamped {

    @Id
    @GeneratedCuid
    private String id;

    @Column(nullable = false, updatable = false)
    private String userId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String content;

    /** For JPA only. */
    protected CvVersion() {
    }

    public CvVersion(String userId, String name, String content) {
        this.userId = userId;
        this.name = name;
        this.content = content;
    }

    public String getId() {
        return id;
    }

    public String getUserId() {
        return userId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }
}
