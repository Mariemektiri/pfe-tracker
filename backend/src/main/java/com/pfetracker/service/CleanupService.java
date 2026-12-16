package com.pfetracker.service;

import com.pfetracker.ai.AnalysisQuota;
import com.pfetracker.repository.CvAnalysisJobRepository;
import com.pfetracker.repository.RateLimitRepository;
import com.pfetracker.repository.SentReminderRepository;
import com.pfetracker.repository.UserRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** Deletes what has expired. */
@Service
public class CleanupService {

    private static final Logger LOG = LoggerFactory.getLogger(CleanupService.class);

    private final UserRepository users;
    private final RateLimitRepository rateLimits;
    private final SentReminderRepository sentReminders;
    private final CvAnalysisJobRepository jobs;
    private final CvAnalysisService analyses;
    private final AnalysisQuota quota;
    private final TransactionTemplate transaction;
    private final Clock clock;

    CleanupService(
            UserRepository users,
            RateLimitRepository rateLimits,
            SentReminderRepository sentReminders,
            CvAnalysisJobRepository jobs,
            CvAnalysisService analyses,
            AnalysisQuota quota,
            TransactionTemplate transaction,
            Clock clock) {
        this.users = users;
        this.rateLimits = rateLimits;
        this.sentReminders = sentReminders;
        this.jobs = jobs;
        this.analyses = analyses;
        this.quota = quota;
        this.transaction = transaction;
        this.clock = clock;
    }

    public void run() {
        Instant now = clock.instant();
        int demos = deleteExpiredDemos();
        transaction.executeWithoutResult(status -> {
            rateLimits.deleteExpired(now);
            sentReminders.deleteBefore(LocalDate.ofInstant(now, ZoneOffset.UTC).minusDays(7));
            jobs.deleteFinishedBefore(now.minus(Duration.ofDays(1)));
        });
        analyses.failAbandoned();
        quota.deleteExpired();
        LOG.info("Cleanup done, {} demo accounts deleted", demos);
    }

    /** The database also deletes all their data (ON DELETE CASCADE). */
    int deleteExpiredDemos() {
        return transaction.execute(status -> users.deleteExpiredDemos(clock.instant()));
    }
}
