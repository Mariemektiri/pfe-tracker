package com.pfetracker.security;

import com.pfetracker.config.AppProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;

/** Exists only when the Google identifiers are set. */
@Configuration
@ConditionalOnExpression("!'${app.google.client-id:}'.isEmpty()")
class GoogleLoginConfig {

    @Bean
    ClientRegistrationRepository clientRegistrations(AppProperties properties) {
        ClientRegistration google = CommonOAuth2Provider.GOOGLE.getBuilder("google")
                .clientId(properties.google().clientId())
                .clientSecret(properties.google().clientSecret())
                // The public address, behind Next.js. The same one as today: nothing to change at Google.
                .redirectUri(properties.url() + "/api/auth/callback/google")
                .scope("openid", "profile", "email")
                // Everything needed is already in the signed ID token: no second call to Google.
                .userInfoUri(null)
                .build();
        return new InMemoryClientRegistrationRepository(google);
    }
}
