package com.pfetracker.security;

import com.pfetracker.entity.User;
import com.pfetracker.repository.UserRepository;
import java.util.List;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

/**
 * Called for each request, once the signature and the expiry are correct. Reading the user makes logout
 * immediate on every device. The role comes from the database, never from the token.
 */
@Component
class UserAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final UserRepository users;

    UserAuthenticationConverter(UserRepository users) {
        this.users = users;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt token) {
        User user = users.findById(token.getSubject())
                .filter(found -> TokenService.isCurrent(token, found))
                .orElseThrow(() -> new InvalidBearerTokenException("Session ended"));
        String role = user.getDemoExpiresAt() == null ? "ROLE_USER" : "ROLE_DEMO";
        return new JwtAuthenticationToken(token, List.of(new SimpleGrantedAuthority(role)));
    }
}
