package com.pfetracker.service;

/** A refusal that the user can understand. The controllers' error handler turns the kind into a status. */
public class ApiException extends RuntimeException {

    public enum Kind {
        NOT_FOUND,
        INVALID_INPUT,
        INVALID_FILE,
        INVALID_LINK,
        INVALID_CREDENTIALS,
        UNAUTHENTICATED,
        EMAIL_TAKEN,
        TOO_MANY_REQUESTS,
        FORBIDDEN,
        ANALYSIS_RUNNING,
        NOT_CONFIGURED,
        EMAIL_NOT_SENT
    }

    private final Kind kind;

    public ApiException(Kind kind, String message) {
        super(message);
        this.kind = kind;
    }

    public Kind kind() {
        return kind;
    }

    /** The same answer whether the object does not exist or belongs to someone else. */
    static ApiException notFound() {
        return new ApiException(Kind.NOT_FOUND, "Élément introuvable.");
    }
}
