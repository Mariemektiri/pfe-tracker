package com.pfetracker.job;

import com.pfetracker.reminder.ReminderService;
import com.pfetracker.service.CleanupService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * What the server does by itself. Every hour and not once a day: 7:00 does not come at the same moment in
 * Casablanca and in Montreal. Each user still receives at most one e-mail a day.
 *
 * <p>Five minutes past the hour: a timer that fires slightly early cannot fall into the previous hour.
 */
@Component
class ScheduledJobs {

    private final ReminderService reminders;
    private final CleanupService cleanup;

    ScheduledJobs(ReminderService reminders, CleanupService cleanup) {
        this.reminders = reminders;
        this.cleanup = cleanup;
    }

    @Scheduled(cron = "${app.jobs.reminders}", zone = "UTC")
    void sendReminders() {
        reminders.sendDue();
    }

    /** Also deletes the demo accounts older than 24 hours. */
    @Scheduled(cron = "${app.jobs.cleanup}", zone = "UTC")
    void cleanUp() {
        cleanup.run();
    }
}
