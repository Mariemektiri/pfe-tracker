package com.pfetracker.entity;

import java.util.EnumSet;
import java.util.Set;

/** PostgreSQL enum "ApplicationStatus". The names are stored in the database and sent in the JSON. */
public enum ApplicationStatus {
    TO_APPLY,
    APPLIED,
    FOLLOWED_UP,
    INTERVIEW,
    OFFER,
    REJECTED;

    /** A follow-up only makes sense while the company has not answered. */
    public static final Set<ApplicationStatus> AWAITING_REPLY = EnumSet.of(APPLIED, FOLLOWED_UP);

    /** A rejection is an answer. */
    public static final Set<ApplicationStatus> REPLIED = EnumSet.of(INTERVIEW, OFFER, REJECTED);
}
