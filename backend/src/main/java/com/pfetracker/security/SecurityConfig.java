package com.pfetracker.security;

import com.pfetracker.config.AppProperties;
import com.pfetracker.security.TokenService.Use;
import com.pfetracker.service.AuthService;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.annotation.web.configurers.oauth2.client.OAuth2LoginConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder.BCryptVersion;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestCustomizers;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/** Everything is private by default: a new route is closed until it is added to PUBLIC. */
@Configuration
class SecurityConfig {

    private static final Logger LOG = LoggerFactory.getLogger(SecurityConfig.class);

    private static final String GOOGLE_START = "/api/auth/signin";
    private static final String GOOGLE_RETURN = "/api/auth/callback/*";

    private static final RequestMatcher PUBLIC = anyOf(
            "/actuator/health",
            "/api/auth/register",
            "/api/auth/login",
            "/api/auth/demo",
            "/api/auth/refresh",
            "/api/auth/logout",
            "/api/auth/providers",
            "/api/auth/email-verifications",
            "/api/auth/password-reset-requests",
            "/api/auth/password-resets",
            GOOGLE_START + "/*",
            GOOGLE_RETURN);

    private static RequestMatcher anyOf(String... paths) {
        return new OrRequestMatcher(List.of(paths).stream()
                .<RequestMatcher>map(path -> PathPatternRequestMatcher.withDefaults().matcher(path))
                .toList());
    }

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            TokenService tokens,
            UserAuthenticationConverter converter,
            ObjectProvider<ClientRegistrationRepository> google,
            AuthCookies cookies,
            AuthService authService,
            AppProperties properties) throws Exception {
        http
                .authorizeHttpRequests(requests -> requests
                        // The error page of a request that was already checked.
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(PUBLIC).permitAll()
                        .anyRequest().authenticated())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .oauth2ResourceServer(server -> server
                        .bearerTokenResolver(accessTokenFromCookie())
                        .jwt(jwt -> jwt.decoder(tokens.decoder(Use.ACCESS)).jwtAuthenticationConverter(converter))
                        .authenticationEntryPoint((request, response, e) -> unauthenticated(response)))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, e) -> unauthenticated(response))
                        .accessDeniedHandler((request, response, e) ->
                                writeError(response, 403, "FORBIDDEN", "Action non autorisée.")))
                .cors(Customizer.withDefaults())
                // No CSRF token. Two protections replace it: SameSite=Lax cookies are not sent with a
                // cross-site POST, and the CORS filter refuses any request whose Origin is not the app.
                .csrf(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .headers(headers -> headers
                        .cacheControl(HeadersConfigurer.CacheControlConfig::disable)
                        .addHeaderWriter(new StaticHeadersWriter(HttpHeaders.CACHE_CONTROL, "private, no-store")));

        ClientRegistrationRepository registrations = google.getIfAvailable();
        if (registrations != null) {
            http.oauth2Login(login -> googleLogin(login, registrations, tokens, cookies, authService, properties));
        }
        return http.build();
    }

    private static void googleLogin(
            OAuth2LoginConfigurer<HttpSecurity> login,
            ClientRegistrationRepository registrations,
            TokenService tokens,
            AuthCookies cookies,
            AuthService authService,
            AppProperties properties) {
        var resolver = new DefaultOAuth2AuthorizationRequestResolver(registrations, GOOGLE_START);
        // PKCE: a stolen authorization code is useless without the secret kept in our cookie.
        resolver.setAuthorizationRequestCustomizer(OAuth2AuthorizationRequestCustomizers.withPkce());
        login
                .loginPage("/login") // Belongs to Next.js. Without it, Spring would generate its own page.
                .authorizedClientRepository(new NoAuthorizedClients())
                .authorizationEndpoint(start -> start
                        .authorizationRequestResolver(resolver)
                        .authorizationRequestRepository(new GoogleLoginCookie(tokens, registrations)))
                .redirectionEndpoint(callback -> callback.baseUri(GOOGLE_RETURN))
                // At this point Spring has verified the ID token: signature, issuer, audience, expiry, nonce.
                .userInfoEndpoint(info -> info.oidcUserService(request ->
                        new GoogleUser(request.getIdToken(), authService.signInWithGoogle(request.getIdToken()))))
                .successHandler((request, response, authentication) -> {
                    cookies.write(response, ((GoogleUser) authentication.getPrincipal()).user());
                    response.sendRedirect(
                            properties.url() + request.getAttribute(GoogleLoginCookie.CALLBACK_PATH));
                })
                .failureHandler((request, response, e) -> {
                    String code = e instanceof OAuth2AuthenticationException oauth
                            ? oauth.getError().getErrorCode() : "OAuthCallbackError";
                    LOG.warn("Google login failed: {}", code.replaceAll("[^\\w.-]", "?"));
                    response.sendRedirect(properties.url() + "/login?error="
                            + URLEncoder.encode(code, StandardCharsets.UTF_8));
                });
    }

    /** On public routes the cookie is ignored: an expired one must not prevent a login. */
    private static BearerTokenResolver accessTokenFromCookie() {
        return request -> {
            if (PUBLIC.matches(request)) return null;
            String token = AuthCookies.read(request, AuthCookies.ACCESS);
            return token == null || token.isEmpty() ? null : token;
        };
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(AppProperties properties) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(List.of(properties.url())); // The exact origin, never "*".
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
        cors.setAllowedHeaders(List.of(HttpHeaders.CONTENT_TYPE));
        cors.setExposedHeaders(List.of("X-Total-Count"));
        cors.setAllowCredentials(true); // Allows the cookies.
        cors.setMaxAge(Duration.ofHours(1));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cors);
        return source;
    }

    /** Same version and cost as the existing hashes, which stay valid. */
    @Bean
    static PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(BCryptVersion.$2B, 12);
    }

    private static void unauthenticated(HttpServletResponse response) throws IOException {
        writeError(response, 401, "UNAUTHENTICATED", "Connexion requise.");
    }

    private static void writeError(HttpServletResponse response, int status, String code, String message)
            throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write(
                "{\"error\":{\"code\":\"" + code + "\",\"message\":\"" + message + "\"}}");
    }
}
