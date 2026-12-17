package com.pfetracker.reminder;

import static org.assertj.core.api.Assertions.assertThat;

import com.icegreen.greenmail.util.GreenMail;
import com.pfetracker.HttpTest;
import com.pfetracker.entity.User;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class ReminderTest extends HttpTest {

    /** 7:00 in Paris. */
    private static final Instant SEVEN_IN_PARIS = Instant.parse("2026-12-16T06:00:00Z");
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 16);

    @Autowired ReminderService service;
    @Autowired GreenMail mailServer;

    @BeforeEach
    void nobodyElse() throws Exception {
        jdbc.update("delete from \"User\"");
        mailServer.purgeEmailFromAllMailboxes();
    }

    /** Another test may have just signed someone up: the confirmation e-mail can still arrive here. */
    private MimeMessage[] receivedReminders() throws Exception {
        List<MimeMessage> reminders = new ArrayList<>();
        for (MimeMessage message : mailServer.getReceivedMessages()) {
            if (message.getHeader("Resend-Idempotency-Key") != null) reminders.add(message);
        }
        return reminders.toArray(MimeMessage[]::new);
    }

    private String user(String timeZone) {
        User user = new User(newEmail());
        user.setName("Léa");
        user.setTimeZone(timeZone);
        user.setEmailVerified(Instant.now());
        return users.saveAndFlush(user).getId();
    }

    private void application(String userId, String id, String status, LocalDate followUp) {
        jdbc.update("""
                insert into "Application" (id, "userId", company, position, status, "followUpAt", contact, "updatedAt")
                values (?, ?, ?, 'Stage', ?::"ApplicationStatus", ?, 'rh@example.com', now())
                """, id, userId, "Société <" + id + ">", status, followUp);
    }

    private void interview(String applicationId, String date) {
        jdbc.update("""
                insert into "Interview" (id, "applicationId", date, type, mode, location, "updatedAt")
                values (?, ?, ?::timestamptz, 'HR', 'REMOTE', 'https://example.com/visio', now())
                """, "i" + applicationId + date, applicationId, date);
    }

    @Test
    void listsFollowUpsOfTodayLateOnesAndTomorrowsInterviews() {
        String lea = user("Europe/Paris");
        application(lea, "today", "APPLIED", TODAY);
        application(lea, "late", "FOLLOWED_UP", TODAY.minusDays(3));
        application(lea, "future", "APPLIED", TODAY.plusDays(1));
        application(lea, "answered", "INTERVIEW", TODAY);
        application(lea, "refused", "REJECTED", null);
        interview("refused", "2026-12-17T10:00:00Z");
        interview("answered", "2026-12-16T22:59:00Z"); // 23:59 today in Paris
        interview("answered", "2026-12-16T23:00:00Z"); // 0:00 tomorrow
        interview("answered", "2026-12-17T22:59:00Z"); // 23:59 tomorrow
        interview("answered", "2026-12-17T23:00:00Z"); // The day after

        List<Reminder> due = service.listDue(SEVEN_IN_PARIS);
        assertThat(due).hasSize(1);
        Reminder reminder = due.get(0);
        assertThat(reminder.day()).isEqualTo(TODAY);
        assertThat(reminder.followUpsToday()).extracting("applicationId").containsExactly("today");
        assertThat(reminder.followUpsLate()).extracting("applicationId").containsExactly("late");
        assertThat(reminder.interviews()).extracting("date").containsExactly(
                Instant.parse("2026-12-16T23:00:00Z"), Instant.parse("2026-12-17T22:59:00Z"));
    }

    @Test
    void writesOnlyToPeopleWhoAgreedAndConfirmedTheirAddress() {
        for (String column : List.of("\"emailReminders\" = false", "\"emailVerified\" = null")) {
            String id = user("Europe/Paris");
            application(id, "a" + id, "APPLIED", TODAY);
            jdbc.update("update \"User\" set " + column + " where id = ?", id);
        }
        user("Europe/Paris"); // Nothing to say.
        assertThat(service.listDue(SEVEN_IN_PARIS)).isEmpty();
    }

    @Test
    void sendsAtSevenInTheTimeZoneOfEachUser() {
        application(user(null), "unknown", "APPLIED", TODAY);
        application(user("America/Montreal"), "montreal", "APPLIED", TODAY);
        application(user("Asia/Kolkata"), "india", "APPLIED", TODAY);

        assertThat(dueAt("2026-12-16T05:59:00Z")).isEmpty();
        assertThat(dueAt("2026-12-16T06:59:00Z")).containsExactly("unknown");
        assertThat(dueAt("2026-12-16T12:05:00Z")).containsExactly("montreal");
        // 7:30 in India at 2:00 UTC: once, whatever the minute of the job.
        assertThat(dueAt("2026-12-16T01:40:00Z")).isEmpty();
        assertThat(dueAt("2026-12-16T02:40:00Z")).containsExactly("india");
    }

    private List<String> dueAt(String now) {
        return service.listDue(Instant.parse(now)).stream()
                .map(reminder -> reminder.followUpsToday().get(0).applicationId()).toList();
    }

    /** A time zone in which it is now 7 a.m. "Etc/GMT-3" means UTC+3. */
    private static String zoneWhereItIsSeven() {
        int offset = 7 - Instant.now().atZone(ZoneOffset.UTC).getHour();
        if (offset < -12) offset += 24;
        return offset == 0 ? "Etc/GMT" : "Etc/GMT" + (offset > 0 ? "-" : "+") + Math.abs(offset);
    }

    @Test
    void sendsOneEmailPerDay() throws Exception {
        String zone = zoneWhereItIsSeven();
        LocalDate today = LocalDate.now(ZoneId.of(zone));
        String lea = user(zone);
        application(lea, "late", "APPLIED", today.minusDays(1));

        service.sendDue();
        service.sendDue();

        MimeMessage[] received = receivedReminders();
        assertThat(received).hasSize(1);
        assertThat(received[0].getSubject()).isEqualTo("1 relance en retard");
        assertThat(received[0].getFrom()[0].toString()).isEqualTo("PFE Tracker <rappels@example.com>");
        assertThat(received[0].getHeader("Resend-Idempotency-Key")).containsExactly("reminder/" + lea + "/" + today);
        MimeMultipart both = (MimeMultipart) ((MimeMultipart) received[0].getContent()).getBodyPart(0).getContent();
        MimeMultipart texts = (MimeMultipart) both.getBodyPart(0).getContent();
        assertThat(texts.getBodyPart(0).getContent().toString())
                .contains("Bonjour Léa,", "- Société <late>, Stage", "Contact : rh@example.com",
                        "https://app.example.com/applications/late",
                        "Ne plus recevoir ce rappel : https://app.example.com/settings");
        assertThat(texts.getBodyPart(1).getContent().toString())
                .contains("Société &lt;late&gt;, Stage</a>").doesNotContain("<late>");
    }

    @Test
    void aFailureDoesNotStopTheOthersAndCanBeTriedAgain() throws Exception {
        String zone = zoneWhereItIsSeven();
        String broken = user(zone);
        String lea = user(zone);
        application(broken, "a", "APPLIED", LocalDate.of(2020, 1, 1));
        application(lea, "b", "APPLIED", LocalDate.of(2020, 1, 1));
        jdbc.update("update \"User\" set email = 'not an address' where id = ?", broken);

        service.sendDue();

        assertThat(receivedReminders()).hasSize(1);
        assertThat(jdbc.queryForList("select \"userId\" from \"SentReminder\"", String.class)).containsExactly(lea);
    }
}
