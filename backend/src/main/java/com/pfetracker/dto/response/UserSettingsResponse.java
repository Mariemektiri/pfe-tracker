package com.pfetracker.dto.response;

import com.pfetracker.entity.User;
import java.time.Instant;

/** The signed-in user and their settings. Nothing about the password. */
public record UserSettingsResponse(
        String id,
        String name,
        String email,
        Instant emailVerified,
        boolean emailReminders,
        String timeZone,
        Instant demoExpiresAt) {

    public static UserSettingsResponse from(User u) {
        return new UserSettingsResponse(
                u.getId(), u.getName(), u.getEmail(), u.getEmailVerified(), u.isEmailReminders(),
                u.getTimeZone(), u.getDemoExpiresAt());
    }
}
