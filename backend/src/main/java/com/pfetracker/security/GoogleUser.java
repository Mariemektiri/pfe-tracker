package com.pfetracker.security;

import com.pfetracker.entity.User;
import java.util.List;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;

/** A verified Google identity, with the matching user of the application. */
class GoogleUser extends DefaultOidcUser {

    private final transient User user;

    GoogleUser(OidcIdToken idToken, User user) {
        super(List.of(), idToken);
        this.user = user;
    }

    User user() {
        return user;
    }
}
