package com.pfetracker.service;

import com.pfetracker.dto.request.SettingsUpdateRequest;
import com.pfetracker.dto.response.UserSettingsResponse;
import com.pfetracker.entity.User;
import com.pfetracker.repository.UserRepository;
import com.pfetracker.service.ApiException.Kind;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** A user only ever reaches their own account: there is no id to pass other than the one in the token. */
@Service
public class UserService {

    private final UserRepository users;
    private final UserTime time;

    UserService(UserRepository users, UserTime time) {
        this.users = users;
        this.time = time;
    }

    @Transactional(readOnly = true)
    public UserSettingsResponse get(String userId) {
        return UserSettingsResponse.from(owner(userId));
    }

    @Transactional
    public UserSettingsResponse update(String userId, SettingsUpdateRequest request) {
        User user = owner(userId);
        if (request.timeZone() != null) user.setTimeZone(known(request.timeZone().orElse(null)));
        if (request.emailReminders() != null) user.setEmailReminders(request.emailReminders().orElseThrow());
        return UserSettingsResponse.from(user);
    }

    /** Sent by the browser at the first visit. Never replaces a time zone that is already saved. */
    @Transactional
    public void detectTimeZone(String userId, String timeZone) {
        users.setTimeZoneIfAbsent(userId, known(timeZone), time.now());
    }

    private User owner(String userId) {
        return users.findById(userId).orElseThrow(ApiException::notFound);
    }

    private static String known(String timeZone) {
        if (timeZone == null || !UserTime.isKnown(timeZone)) {
            throw new ApiException(Kind.INVALID_INPUT, "Fuseau horaire inconnu.");
        }
        return timeZone;
    }
}
