package com.pfetracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.time.Instant;
import org.hibernate.annotations.DynamicUpdate;

/** A person, or a temporary demo account. Never returned by the API: it holds the password hash. */
@Entity
@DynamicUpdate // Writes only the changed columns: two simultaneous requests do not undo each other.
public class User extends Timestamped {

    @Id
    @GeneratedCuid
    private String id;

    private String name;

    @Column(nullable = false)
    private String email;

    private Instant emailVerified;

    private String image;

    @Column(nullable = false)
    private boolean emailReminders = true;

    private Instant verificationSentAt;

    private String timeZone;

    // bcrypt. Null for an account that only uses Google.
    private String passwordHash;

    // Increasing this number signs out every device.
    @Column(nullable = false)
    private int sessionVersion;

    // Set only for a demo account, deleted after this date.
    private Instant demoExpiresAt;

    /** For JPA only. */
    protected User() {
    }

    public User(String email) {
        this.email = email;
    }

    public String getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public Instant getEmailVerified() {
        return emailVerified;
    }

    public void setEmailVerified(Instant emailVerified) {
        this.emailVerified = emailVerified;
    }

    public String getImage() {
        return image;
    }

    public void setImage(String image) {
        this.image = image;
    }

    public boolean isEmailReminders() {
        return emailReminders;
    }

    public void setEmailReminders(boolean emailReminders) {
        this.emailReminders = emailReminders;
    }

    public Instant getVerificationSentAt() {
        return verificationSentAt;
    }

    public void setVerificationSentAt(Instant verificationSentAt) {
        this.verificationSentAt = verificationSentAt;
    }

    public String getTimeZone() {
        return timeZone;
    }

    public void setTimeZone(String timeZone) {
        this.timeZone = timeZone;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public int getSessionVersion() {
        return sessionVersion;
    }

    public void setSessionVersion(int sessionVersion) {
        this.sessionVersion = sessionVersion;
    }

    public Instant getDemoExpiresAt() {
        return demoExpiresAt;
    }

    public void setDemoExpiresAt(Instant demoExpiresAt) {
        this.demoExpiresAt = demoExpiresAt;
    }
}
