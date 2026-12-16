package com.pfetracker.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import java.io.Serializable;
import java.time.LocalDate;

/** The reminder of this day was sent to this user. Two identical rows cannot exist. */
@Entity
@IdClass(SentReminder.Key.class)
public class SentReminder {

    public record Key(String userId, LocalDate day) implements Serializable {
    }

    @Id
    private String userId;

    @Id
    private LocalDate day;

    /** For JPA only. */
    protected SentReminder() {
    }
}
