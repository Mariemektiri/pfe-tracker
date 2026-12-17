package com.pfetracker.dto.response;

/** The optional ways to sign in, so that the login page hides a button that could not work. */
public record ProvidersResponse(boolean google) {
}
