package com.pfetracker.dto.response;

import com.pfetracker.entity.User;
import java.time.Instant;

/** The settings of the signed-in user. Nothing about the password. */
public record UserSettingsResponse(
        String email, Instant emailVerified, boolean emailReminders, String timeZone, Instant demoExpiresAt) {

    public static UserSettingsResponse from(User u) {
        return new UserSettingsResponse(
                u.getEmail(), u.getEmailVerified(), u.isEmailReminders(), u.getTimeZone(), u.getDemoExpiresAt());
    }
}
