package com.pfetracker;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;
import org.springframework.context.annotation.Bean;

// Excluded: it would create a default user with a password printed in the logs.
@ConfigurationPropertiesScan
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class PfeTrackerApiApplication {

    public static void main(String[] args) {
        SpringApplication.run(PfeTrackerApiApplication.class, args);
    }

    /** The current time, replaced by a fixed one in unit tests. */
    @Bean
    static Clock clock() {
        return Clock.systemUTC();
    }
}
