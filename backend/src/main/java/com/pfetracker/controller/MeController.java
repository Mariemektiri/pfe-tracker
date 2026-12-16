package com.pfetracker.controller;

import com.pfetracker.dto.response.UserSettingsResponse;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.UserService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class MeController {

    private final UserService users;

    MeController(UserService users) {
        this.users = users;
    }

    @GetMapping("/api/me")
    UserSettingsResponse get(@CurrentUserId String userId) {
        return users.get(userId);
    }
}
