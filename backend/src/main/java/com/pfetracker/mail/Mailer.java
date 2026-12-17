package com.pfetracker.mail;

import com.pfetracker.config.AppProperties;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.springframework.boot.mail.autoconfigure.MailProperties;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.mail.MailException;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/** The only place that sends e-mails. */
@Component
public class Mailer {

    private final JavaMailSender sender;
    private final String from;
    private final boolean configured;

    Mailer(JavaMailSender sender, MailProperties smtp, AppProperties properties) {
        this.sender = sender;
        this.from = properties.emailFrom();
        this.configured = hasText(smtp.getHost()) && hasText(from);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    /** False when SMTP_HOST or EMAIL_FROM is missing. */
    public boolean isConfigured() {
        return configured;
    }

    /** @param idempotencyKey Resend sends a single e-mail per key during 24 hours; may be null */
    public void send(Email email, String idempotencyKey) throws MailException {
        MimeMessage message = sender.createMimeMessage();
        try {
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(from);
            helper.setTo(email.to());
            helper.setSubject(email.subject());
            helper.setText(email.text(), email.html());
            if (idempotencyKey != null) message.setHeader("Resend-Idempotency-Key", idempotencyKey);
        } catch (MessagingException e) {
            throw new MailPreparationException(e);
        }
        sender.send(message);
    }

    /** For the log: the names of the errors, without their messages, which may contain the address. */
    public static String reason(MailException e) {
        Throwable cause = e instanceof MailSendException sending && sending.getMessageExceptions().length > 0
                ? sending.getMessageExceptions()[0] : NestedExceptionUtils.getMostSpecificCause(e);
        return e.getClass().getSimpleName() + ", " + cause.getClass().getSimpleName();
    }
}
