package com.pfetracker.security;

import com.pfetracker.security.TokenService.Use;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.util.Map;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.AuthorizationRequestRepository;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.endpoint.OAuth2ParameterNames;
import org.springframework.security.oauth2.core.endpoint.PkceParameterNames;
import org.springframework.security.oauth2.core.oidc.endpoint.OidcParameterNames;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;

/**
 * Remembers the login in progress while the user is at Google. Spring normally uses a server session for
 * that; here it is a signed cookie. The values are copied one by one: rebuilding a Java object from a
 * cookie (deserialization) would be dangerous.
 */
class GoogleLoginCookie implements AuthorizationRequestRepository<OAuth2AuthorizationRequest> {

    /** Request attribute: where to go after the login. */
    static final String CALLBACK_PATH = GoogleLoginCookie.class.getName() + ".callbackPath";

    private final TokenService tokens;
    private final ClientRegistrationRepository registrations;

    GoogleLoginCookie(TokenService tokens, ClientRegistrationRepository registrations) {
        this.tokens = tokens;
        this.registrations = registrations;
    }

    @Override
    public void saveAuthorizationRequest(
            OAuth2AuthorizationRequest login, HttpServletRequest request, HttpServletResponse response) {
        String token = tokens.issue(Use.GOOGLE_LOGIN, JwtClaimsSet.builder()
                .claim("state", login.getState())
                .claim("nonce", login.getAttribute(OidcParameterNames.NONCE))
                .claim("verifier", login.getAttribute(PkceParameterNames.CODE_VERIFIER))
                .claim("path", SafePath.orDefault(request.getParameter("callbackUrl"))));
        AuthCookies.set(response, AuthCookies.GOOGLE_LOGIN, token, Use.GOOGLE_LOGIN.validity);
    }

    @Override
    public OAuth2AuthorizationRequest loadAuthorizationRequest(HttpServletRequest request) {
        Jwt saved = tokens.read(Use.GOOGLE_LOGIN, AuthCookies.read(request, AuthCookies.GOOGLE_LOGIN)).orElse(null);
        // Without the same state, this return from Google was not started by this browser.
        if (saved == null || !saved.getClaimAsString("state").equals(request.getParameter("state"))) return null;

        request.setAttribute(CALLBACK_PATH, saved.getClaimAsString("path"));
        ClientRegistration google = registrations.findByRegistrationId("google");
        return OAuth2AuthorizationRequest.authorizationCode()
                .authorizationUri(google.getProviderDetails().getAuthorizationUri())
                .clientId(google.getClientId())
                .redirectUri(google.getRedirectUri())
                .scopes(google.getScopes())
                .state(saved.getClaimAsString("state"))
                .attributes(attributes -> attributes.putAll(Map.of(
                        OAuth2ParameterNames.REGISTRATION_ID, "google",
                        OidcParameterNames.NONCE, saved.getClaimAsString("nonce"),
                        PkceParameterNames.CODE_VERIFIER, saved.getClaimAsString("verifier"))))
                .build();
    }

    @Override
    public OAuth2AuthorizationRequest removeAuthorizationRequest(
            HttpServletRequest request, HttpServletResponse response) {
        OAuth2AuthorizationRequest login = loadAuthorizationRequest(request);
        AuthCookies.set(response, AuthCookies.GOOGLE_LOGIN, "", Duration.ZERO);
        return login;
    }
}
