package com.pfetracker;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

// Excluded: it would create a default user with a password printed in the logs.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class PfeTrackerApiApplication {

    public static void main(String[] args) {
        SpringApplication.run(PfeTrackerApiApplication.class, args);
    }
}
