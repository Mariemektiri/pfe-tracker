package com.pfetracker.demo;

import com.pfetracker.ai.CvQuotes;
import com.pfetracker.demo.DemoData.DemoApplication;
import com.pfetracker.demo.DemoData.DemoInterview;
import com.pfetracker.demo.DemoData.Step;
import com.pfetracker.entity.Application;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.entity.CvAnalysis;
import com.pfetracker.entity.CvVersion;
import com.pfetracker.entity.Interview;
import com.pfetracker.entity.StatusChange;
import com.pfetracker.entity.User;
import com.pfetracker.repository.ApplicationRepository;
import com.pfetracker.repository.CvAnalysisRepository;
import com.pfetracker.repository.CvVersionRepository;
import com.pfetracker.repository.InterviewRepository;
import com.pfetracker.repository.SentCvRepository;
import com.pfetracker.repository.StatusChangeRepository;
import com.pfetracker.repository.UserRepository;
import com.pfetracker.security.RateLimiter;
import com.pfetracker.security.RateLimiter.Limit;
import com.pfetracker.service.ApiException;
import com.pfetracker.service.ApiException.Kind;
import com.pfetracker.service.UserTime;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * One account per visitor, not a shared one: nobody can read, change or empty the demo of someone else.
 * The scheduled cleanup deletes it after 24 hours, and the session stops working at that moment.
 */
@Service
public class DemoService {

    static final Duration VALIDITY = Duration.ofHours(24);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final CvVersionRepository cvVersions;
    private final ApplicationRepository applications;
    private final StatusChangeRepository statusChanges;
    private final InterviewRepository interviews;
    private final CvAnalysisRepository analyses;
    private final SentCvRepository sentCvs;
    private final RateLimiter rateLimiter;
    private final TransactionTemplate transaction;
    private final Clock clock;
    private final DemoData data;

    DemoService(
            UserRepository users,
            CvVersionRepository cvVersions,
            ApplicationRepository applications,
            StatusChangeRepository statusChanges,
            InterviewRepository interviews,
            CvAnalysisRepository analyses,
            SentCvRepository sentCvs,
            RateLimiter rateLimiter,
            TransactionTemplate transaction,
            Clock clock,
            JsonMapper json) {
        this.users = users;
        this.cvVersions = cvVersions;
        this.applications = applications;
        this.statusChanges = statusChanges;
        this.interviews = interviews;
        this.analyses = analyses;
        this.sentCvs = sentCvs;
        this.rateLimiter = rateLimiter;
        this.transaction = transaction;
        this.clock = clock;
        this.data = DemoData.read(json);
    }

    /** @param timeZone the visitor's, or null if it is unknown */
    public User create(String timeZone, String ip) {
        if (!rateLimiter.consume(Limit.DEMO_IP, ip) || !rateLimiter.consume(Limit.DEMO_TOTAL, "all")) {
            throw new ApiException(
                    Kind.TOO_MANY_REQUESTS, "La démonstration est très demandée. Réessayez dans une heure.");
        }
        String zone = timeZone != null && UserTime.isKnown(timeZone) ? timeZone : null;
        // All of it or nothing: no half-empty demo.
        return transaction.execute(status -> createAll(zone));
    }

    private User createAll(String timeZone) {
        Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
        ZoneId zone = UserTime.zone(timeZone == null ? UserTime.DEFAULT_ZONE : timeZone);

        byte[] random = new byte[16];
        RANDOM.nextBytes(random);
        // ".invalid" is reserved: no e-mail can ever reach this address.
        User user = new User("demo-" + HexFormat.of().formatHex(random) + "@demo.invalid");
        user.setName(data.userName());
        user.setEmailReminders(false);
        user.setTimeZone(timeZone);
        user.setDemoExpiresAt(now.plus(VALIDITY));
        users.saveAndFlush(user);

        CvVersion analyzed = null;
        for (DemoData.Cv cv : data.cvVersions()) {
            CvVersion saved = cvVersions.save(new CvVersion(user.getId(), cv.name(), cv.content()));
            if (cv.name().equals(data.analyzedCv())) analyzed = saved;
        }
        for (DemoApplication demo : data.applications()) {
            create(demo, user.getId(), analyzed, now, zone);
        }
        return user;
    }

    private void create(DemoApplication demo, String userId, CvVersion cv, Instant now, ZoneId zone) {
        LocalDate today = LocalDate.ofInstant(now, zone);
        List<Step> history = demo.history();
        Step last = history.get(history.size() - 1);

        Application application = new Application(userId, demo.company(), demo.position());
        application.setOfferUrl(demo.offerUrl());
        application.setOfferText(demo.offerText());
        application.setContact(demo.contact());
        application.setNotes(demo.notes());
        application.setCvUrl(demo.cvUrl());
        application.setStatus(last.status());
        history.stream().filter(step -> step.status() == ApplicationStatus.APPLIED).findFirst()
                .ifPresent(step -> application.setAppliedAt(today.minusDays(step.daysAgo())));
        if (demo.followUpInDays() != null) application.setFollowUpAt(today.plusDays(demo.followUpInDays()));
        application.setDates(daysBefore(now, history.get(0)), daysBefore(now, last));
        applications.saveAndFlush(application);

        ApplicationStatus previous = null;
        for (Step step : history) {
            StatusChange change = new StatusChange(application, previous, step.status());
            change.setChangedAt(daysBefore(now, step));
            statusChanges.save(change);
            previous = step.status();
        }
        for (DemoInterview demoInterview : demo.interviews()) {
            Instant date = UserTime.toInstant(
                    today.plusDays(demoInterview.inDays()).atTime(LocalTime.parse(demoInterview.time())), zone);
            Interview interview = new Interview(application, date, demoInterview.type(), demoInterview.mode());
            interview.setLocation(demoInterview.location());
            interview.setNotes(demoInterview.notes());
            interviews.save(interview);
        }
        if (demo.analysis() != null) {
            var result = demo.analysis().withUnknownQuotes(CvQuotes.unknownIn(demo.analysis(), cv.getContent()));
            analyses.save(new CvAnalysis(application, cv, cv.getName(), data.model(), result));
        }
        if (demo.sentCv() != null) {
            byte[] pdf = DemoPdf.of(cv.getContent().replace(data.pdfTitle(), demo.sentCv().title()));
            sentCvs.save(application.getId(), userId, demo.sentCv().fileName(), pdf.length, pdf, now);
        }
    }

    private static Instant daysBefore(Instant now, Step step) {
        return now.minus(Duration.ofDays(step.daysAgo()));
    }
}
