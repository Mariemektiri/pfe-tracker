package com.pfetracker.security;

import com.pfetracker.entity.User;
import com.pfetracker.security.TokenService.Use;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.web.util.WebUtils;

/**
 * The only place that writes the cookies.
 *
 * <ul>
 *   <li>HttpOnly: JavaScript cannot read them.
 *   <li>Secure: sent over HTTPS only (Chrome and Firefox make an exception for localhost).
 *   <li>SameSite=Lax: not sent with a POST, PATCH or DELETE coming from another site. "Strict" would
 *       also break the return from Google and the links in e-mails.
 *   <li>"__Host-" prefix: the browser refuses the cookie without Secure, and a neighbouring subdomain
 *       cannot replace it.
 * </ul>
 */
@Component
public class AuthCookies {

    public static final String ACCESS = "__Host-access_token";
    public static final String REFRESH = "__Host-refresh_token";
    static final String GOOGLE_LOGIN = "__Host-google_login";

    private final TokenService tokens;

    AuthCookies(TokenService tokens) {
        this.tokens = tokens;
    }

    /** Opens or renews the session. */
    public void write(HttpServletResponse response, User user) {
        set(response, ACCESS, tokens.issue(Use.ACCESS, user), Use.ACCESS.validity);
        set(response, REFRESH, tokens.issue(Use.REFRESH, user), Use.REFRESH.validity);
    }

    public void clear(HttpServletResponse response) {
        set(response, ACCESS, "", Duration.ZERO);
        set(response, REFRESH, "", Duration.ZERO);
    }

    static void set(HttpServletResponse response, String name, String value, Duration maxAge) {
        ResponseCookie cookie = ResponseCookie.from(name, value)
                .httpOnly(true).secure(true).sameSite("Lax").path("/").maxAge(maxAge).build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    public static String read(HttpServletRequest request, String name) {
        Cookie cookie = WebUtils.getCookie(request, name);
        return cookie == null ? null : cookie.getValue();
    }
}
