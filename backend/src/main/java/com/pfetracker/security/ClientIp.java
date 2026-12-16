package com.pfetracker.security;

import com.pfetracker.config.AppProperties;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.stereotype.Component;

/**
 * Address of the visitor, for the rate limits. Requests arrive through Next.js, so the direct address is
 * the one of Next.js. The header it sends is believed only with the shared secret: otherwise, anyone
 * could invent a new address for each attempt.
 */
@Component
public class ClientIp {

    private final String proxySecret;

    ClientIp(AppProperties properties) {
        proxySecret = properties.proxySecret();
    }

    public String of(HttpServletRequest request) {
        String address = request.getHeader("X-Client-Ip");
        return address != null && isFromNextJs(request) ? address : request.getRemoteAddr();
    }

    private boolean isFromNextJs(HttpServletRequest request) {
        String received = request.getHeader("X-Proxy-Secret");
        return proxySecret != null && !proxySecret.isEmpty() && received != null
                && MessageDigest.isEqual(
                        received.getBytes(StandardCharsets.UTF_8), proxySecret.getBytes(StandardCharsets.UTF_8));
    }
}
