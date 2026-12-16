package com.pfetracker.service;

import com.pfetracker.dto.response.UserSettingsResponse;
import com.pfetracker.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** A user only ever reaches their own account: there is no id to pass other than the one in the token. */
@Service
@Transactional(readOnly = true)
public class UserService {

    private final UserRepository users;

    UserService(UserRepository users) {
        this.users = users;
    }

    public UserSettingsResponse get(String userId) {
        return users.findById(userId).map(UserSettingsResponse::from).orElseThrow(ApiException::notFound);
    }
}
