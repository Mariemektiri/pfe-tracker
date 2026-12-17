package com.pfetracker.controller;

import com.pfetracker.dto.request.DeleteAccountRequest;
import com.pfetracker.dto.request.SettingsUpdateRequest;
import com.pfetracker.dto.request.TimeZoneRequest;
import com.pfetracker.dto.response.AccountSummaryResponse;
import com.pfetracker.dto.response.UserSettingsResponse;
import com.pfetracker.security.AuthCookies;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.AccountService;
import com.pfetracker.service.UserService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/me")
class MeController {

    private final UserService users;
    private final AccountService accounts;
    private final AuthCookies cookies;
    private final JsonMapper json;

    MeController(UserService users, AccountService accounts, AuthCookies cookies, JsonMapper json) {
        this.users = users;
        this.accounts = accounts;
        this.cookies = cookies;
        this.json = json;
    }

    @GetMapping
    UserSettingsResponse get(@CurrentUserId String userId) {
        return users.get(userId);
    }

    @PatchMapping
    UserSettingsResponse update(@CurrentUserId String userId, @Valid @RequestBody SettingsUpdateRequest body) {
        return users.update(userId, body);
    }

    @PutMapping("/detected-time-zone")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void detectTimeZone(@CurrentUserId String userId, @Valid @RequestBody TimeZoneRequest body) {
        users.detectTimeZone(userId, body.timeZone());
    }

    @GetMapping("/summary")
    AccountSummaryResponse summary(@CurrentUserId String userId) {
        return accounts.summary(userId);
    }

    /** A file to download, with line breaks because a person may open it. */
    @GetMapping("/export")
    ResponseEntity<byte[]> export(@CurrentUserId String userId) {
        byte[] file = json.writerWithDefaultPrettyPrinter().writeValueAsBytes(accounts.export(userId));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/json;charset=utf-8"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"pfe-tracker-mes-donnees.json\"")
                .body(file);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(
            @CurrentUserId String userId, @Valid @RequestBody DeleteAccountRequest body, HttpServletResponse response) {
        accounts.delete(userId, body);
        cookies.clear(response);
    }
}
