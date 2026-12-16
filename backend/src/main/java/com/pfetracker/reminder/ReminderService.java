package com.pfetracker.reminder;

import static java.util.stream.Collectors.groupingBy;

import com.pfetracker.config.AppProperties;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.repository.ReminderRepository;
import com.pfetracker.repository.ReminderRepository.FollowUp;
import com.pfetracker.repository.ReminderRepository.PlannedInterview;
import com.pfetracker.repository.SentReminderRepository;
import com.pfetracker.service.UserTime;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.mail.autoconfigure.MailProperties;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The daily e-mail: follow-ups due today or late, and tomorrow's interviews. Nothing to say: no e-mail.
 */
@Service
public class ReminderService {

    private static final Logger LOG = LoggerFactory.getLogger(ReminderService.class);

    /** Each user receives the reminder during this hour, in their own time zone. */
    private static final int REMINDER_HOUR = 7;
    /** Resend accepts 10 e-mails per second. */
    private static final long DELAY_BETWEEN_EMAILS_MS = 150;

    private final ReminderRepository reminders;
    private final SentReminderRepository sentReminders;
    private final JavaMailSender mail;
    private final boolean configured;
    private final AppProperties properties;
    private final TransactionTemplate transaction;
    private final Clock clock;

    ReminderService(
            ReminderRepository reminders,
            SentReminderRepository sentReminders,
            JavaMailSender mail,
            MailProperties mailProperties,
            AppProperties properties,
            TransactionTemplate transaction,
            Clock clock) {
        this.reminders = reminders;
        this.sentReminders = sentReminders;
        this.mail = mail;
        this.configured = hasText(mailProperties.getHost()) && hasText(properties.emailFrom());
        this.properties = properties;
        this.transaction = transaction;
        this.clock = clock;
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    /** Sends the reminders of the users for whom it is now between 7:00 and 7:59. */
    public void sendDue() {
        if (!configured) {
            LOG.warn("Reminders: SMTP_HOST or EMAIL_FROM is missing, nothing is sent");
            return;
        }
        int sent = 0;
        int failed = 0;
        for (Reminder reminder : listDue(clock.instant())) {
            String userId = reminder.user().id();
            // Written before the sending: two servers running the job cannot both send it.
            if (transaction.execute(status -> sentReminders.reserve(userId, reminder.day())) == 0) continue;
            try {
                send(reminder);
                sent++;
            } catch (MailException | MessagingException e) {
                failed++;
                transaction.execute(status -> sentReminders.release(userId, reminder.day()));
                LOG.error("Reminder not sent ({}): {}", userId, reason(e));
            }
            try {
                Thread.sleep(DELAY_BETWEEN_EMAILS_MS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt(); // The server is stopping.
                break;
            }
        }
        LOG.info("Reminders: {} sent, {} failed", sent, failed);
    }

    /** The names of the errors, without their messages, which may contain the address. */
    private static String reason(Exception e) {
        Throwable cause = e instanceof MailSendException sending && sending.getMessageExceptions().length > 0
                ? sending.getMessageExceptions()[0] : NestedExceptionUtils.getMostSpecificCause(e);
        return e.getClass().getSimpleName() + ", " + cause.getClass().getSimpleName();
    }

    List<Reminder> listDue(Instant now) {
        // Reasoning on the start of the hour: otherwise a zone shifted by 30 minutes (India) could be
        // served twice or never, depending on the minute at which the job runs.
        Instant hour = now.truncatedTo(ChronoUnit.HOURS);
        List<Reminder> due = new ArrayList<>();
        for (String saved : reminders.findTimeZones()) {
            String timeZone = saved == null ? UserTime.DEFAULT_ZONE : saved;
            if (hour.atZone(UserTime.zone(timeZone)).getHour() == REMINDER_HOUR) {
                due.addAll(listFor(saved, timeZone, hour));
            }
        }
        return due;
    }

    private List<Reminder> listFor(String saved, String timeZone, Instant hour) {
        ZoneId zone = UserTime.zone(timeZone);
        LocalDate day = LocalDate.ofInstant(hour, zone);
        Map<String, List<FollowUp>> followUps =
                reminders.findFollowUps(saved, day, ApplicationStatus.AWAITING_REPLY).stream()
                        .collect(groupingBy(FollowUp::userId));
        Map<String, List<PlannedInterview>> interviews = reminders.findInterviews(
                        saved,
                        UserTime.toInstant(day.plusDays(1).atStartOfDay(), zone),
                        UserTime.toInstant(day.plusDays(2).atStartOfDay(), zone),
                        ApplicationStatus.REJECTED).stream()
                .collect(groupingBy(PlannedInterview::userId));

        return reminders.findRecipients(saved).stream()
                .map(user -> {
                    List<FollowUp> mine = followUps.getOrDefault(user.id(), List.of());
                    return new Reminder(
                            user, day, timeZone,
                            mine.stream().filter(followUp -> followUp.day().equals(day)).toList(),
                            mine.stream().filter(followUp -> followUp.day().isBefore(day)).toList(),
                            interviews.getOrDefault(user.id(), List.of()));
                })
                .filter(reminder -> !reminder.isEmpty()).toList();
    }

    private void send(Reminder reminder) throws MessagingException {
        ReminderEmail email = ReminderEmail.of(reminder, properties.url());
        MimeMessage message = mail.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
        helper.setFrom(properties.emailFrom());
        helper.setTo(reminder.user().email());
        helper.setSubject(email.subject());
        helper.setText(email.text(), email.html());
        // Same key as the Next.js application: Resend sends one e-mail per key during 24 hours.
        message.setHeader("Resend-Idempotency-Key", "reminder/" + reminder.user().id() + "/" + reminder.day());
        mail.send(message);
    }
}
