package com.pfetracker.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** The "app" part of application.yml. The application refuses to start if a value is wrong. */
@Validated
@ConfigurationProperties("app")
public record AppProperties(
        @NotBlank String url,
        @NotNull @Size(min = 32, message = "AUTH_SECRET must contain at least 32 characters") String authSecret,
        String proxySecret,
        Google google) {

    public record Google(String clientId, String clientSecret) {
    }

    public AppProperties {
        if (url != null && url.endsWith("/")) url = url.substring(0, url.length() - 1);
    }
}
