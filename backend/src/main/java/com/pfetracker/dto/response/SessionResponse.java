package com.pfetracker.dto.response;

import com.pfetracker.entity.User;

/** The person who has just signed in. The tokens are in the cookies, never in the JSON. */
public record SessionResponse(String id, String name, String email) {

    public static SessionResponse from(User user) {
        return new SessionResponse(user.getId(), user.getName(), user.getEmail());
    }
}
