package com.pfetracker;

import com.icegreen.greenmail.util.GreenMail;
import com.icegreen.greenmail.util.ServerSetup;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.test.context.DynamicPropertyRegistrar;

/** Replaces the two outside services, so that no test sends an e-mail or calls Claude. */
@TestConfiguration(proxyBeanMethods = false)
public class TestServers {

    @Bean(initMethod = "start", destroyMethod = "stop")
    GreenMail mailServer() {
        GreenMail server = new GreenMail(new ServerSetup(0, "127.0.0.1", ServerSetup.PROTOCOL_SMTP));
        server.setUser("sender@example.com", "resend", "smtp-password");
        return server;
    }

    @Bean(destroyMethod = "stop")
    FakeClaude fakeClaude() throws Exception {
        return new FakeClaude();
    }

    @Bean
    DynamicPropertyRegistrar addresses(GreenMail mail, FakeClaude claude) {
        return registry -> {
            registry.add("spring.mail.host", () -> "127.0.0.1");
            registry.add("spring.mail.port", () -> mail.getSmtp().getPort());
            registry.add("app.anthropic.base-url", claude::url);
        };
    }
}
