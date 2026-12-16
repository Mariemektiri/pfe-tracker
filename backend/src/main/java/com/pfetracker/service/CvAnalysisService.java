package com.pfetracker.service;

import com.pfetracker.ai.AnalysisQuota;
import com.pfetracker.ai.CvAnalyzer;
import com.pfetracker.ai.CvAnalyzer.Analysis;
import com.pfetracker.ai.CvAnalyzer.AnalysisFailed;
import com.pfetracker.ai.CvQuotes;
import com.pfetracker.dto.request.CvAnalysisRequest;
import com.pfetracker.dto.response.AnalysisJobResponse;
import com.pfetracker.dto.response.AnalysisQuotaResponse;
import com.pfetracker.dto.response.CvAnalysisResponse;
import com.pfetracker.entity.Application;
import com.pfetracker.entity.CvAnalysis;
import com.pfetracker.entity.CvAnalysisJob;
import com.pfetracker.entity.CvVersion;
import com.pfetracker.repository.ApplicationRepository;
import com.pfetracker.repository.CvAnalysisJobRepository;
import com.pfetracker.repository.CvAnalysisJobRepository.Stale;
import com.pfetracker.repository.CvAnalysisRepository;
import com.pfetracker.repository.CvVersionRepository;
import com.pfetracker.repository.UserRepository;
import com.pfetracker.service.ApiException.Kind;
import java.time.Duration;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * AI analysis of a CV. The request only creates a job: a few threads call Claude, which can take up to
 * 170 seconds, and no database connection is held meanwhile.
 */
@Service
public class CvAnalysisService {

    /** A job this old was lost by a server that stopped. Longer than the worst wait in the queue. */
    static final Duration ABANDONED_AFTER = Duration.ofMinutes(10);

    private static final Logger LOG = LoggerFactory.getLogger(CvAnalysisService.class);
    private static final String DELETED = "La candidature ou le CV a été supprimé pendant l'analyse.";

    private final ApplicationRepository applications;
    private final CvVersionRepository cvVersions;
    private final CvAnalysisRepository analyses;
    private final CvAnalysisJobRepository jobs;
    private final UserRepository users;
    private final CvAnalyzer analyzer;
    private final AnalysisQuota quota;
    private final AsyncTaskExecutor executor;
    private final TransactionTemplate transaction;
    private final UserTime time;

    CvAnalysisService(
            ApplicationRepository applications,
            CvVersionRepository cvVersions,
            CvAnalysisRepository analyses,
            CvAnalysisJobRepository jobs,
            UserRepository users,
            CvAnalyzer analyzer,
            AnalysisQuota quota,
            @Qualifier("analysisExecutor") AsyncTaskExecutor executor,
            TransactionTemplate transaction,
            UserTime time) {
        this.applications = applications;
        this.cvVersions = cvVersions;
        this.analyses = analyses;
        this.jobs = jobs;
        this.users = users;
        this.analyzer = analyzer;
        this.quota = quota;
        this.executor = executor;
        this.transaction = transaction;
        this.time = time;
    }

    /** The steps are in the same order as in Next.js, so that the user sees the same message. */
    public AnalysisJobResponse start(String userId, String applicationId, CvAnalysisRequest request) {
        CvVersion cv = transaction.execute(status -> {
            Application application = applications.findByIdAndUserId(applicationId, userId)
                    .orElseThrow(() -> new ApiException(Kind.NOT_FOUND, "Cette candidature n'existe plus."));
            CvVersion found = cvVersions.findByIdAndUserId(request.cvVersionId(), userId)
                    .orElseThrow(() -> new ApiException(Kind.NOT_FOUND, "Ce CV n'existe plus."));
            // Saved first: the pasted text is not lost if the analysis fails.
            if (!request.offerText().equals(application.getOfferText())) {
                application.setOfferText(request.offerText());
                applications.save(application);
            }
            return found;
        });

        // Open to everyone without registration, the demo would use up the common limit.
        if (users.findById(userId).filter(user -> user.getDemoExpiresAt() == null).isEmpty()) {
            throw new ApiException(Kind.FORBIDDEN, "L'analyse IA est désactivée dans la démonstration.");
        }
        if (!analyzer.isConfigured()) {
            throw new ApiException(Kind.NOT_CONFIGURED, "L'analyse IA n'est pas encore configurée.");
        }
        failAbandoned();
        if (jobs.existsActive(applicationId, userId)) throw alreadyRunning();

        consumeQuota(userId);
        CvAnalysisJob job;
        try {
            job = transaction.execute(status -> jobs.saveAndFlush(new CvAnalysisJob(
                    applications.findByIdAndUserId(applicationId, userId).orElseThrow(ApiException::notFound),
                    time.now())));
        } catch (DataIntegrityViolationException e) {
            giveBack(userId);
            throw alreadyRunning(); // Two simultaneous requests: the unique index accepted only one.
        } catch (RuntimeException e) {
            giveBack(userId);
            throw e;
        }
        try {
            executor.execute(() -> run(job.getId(), userId, applicationId, cv, request.offerText()));
        } catch (TaskRejectedException e) {
            transaction.execute(status -> jobs.deleteQueued(job.getId()));
            giveBack(userId);
            throw new ApiException(Kind.TOO_MANY_REQUESTS,
                    "Trop d'analyses sont en cours. Réessayez dans quelques minutes : cet essai n'est pas compté.");
        }
        return AnalysisJobResponse.from(job);
    }

    /** Counted before the call: simultaneous requests cannot exceed the limit. */
    private void consumeQuota(String userId) {
        if (!quota.consumeUser(userId)) {
            throw new ApiException(
                    Kind.TOO_MANY_REQUESTS, "Vous avez atteint la limite d'analyses par 24 heures.");
        }
        if (!quota.consumeTotal()) {
            quota.giveBackUser(userId);
            throw new ApiException(Kind.TOO_MANY_REQUESTS,
                    "L'analyse IA est très demandée aujourd'hui. Réessayez demain : cet essai n'est pas compté.");
        }
    }

    private void giveBack(String userId) {
        quota.giveBackUser(userId);
        quota.giveBackTotal();
    }

    private static ApiException alreadyRunning() {
        return new ApiException(Kind.ANALYSIS_RUNNING, "Une analyse est déjà en cours pour cette candidature.");
    }

    /** In a background thread: an exception would reach nobody, so every path ends the job. */
    private void run(String jobId, String userId, String applicationId, CvVersion cv, String offer) {
        try {
            if (transaction.execute(status -> jobs.start(jobId)) == 0) return; // Deleted or abandoned.
            Analysis analysis = analyzer.analyze(cv.getContent(), offer);
            if (!save(jobId, userId, applicationId, cv, analysis)) fail(jobId, userId, DELETED, true);
        } catch (AnalysisFailed e) {
            Thread.interrupted(); // If the server is stopping, the database must still be updated.
            fail(jobId, userId, e.getMessage(), e.isCounted());
        } catch (DataIntegrityViolationException e) {
            fail(jobId, userId, DELETED, true); // Deleted just before the saving.
        } catch (RuntimeException e) {
            LOG.error("AI analysis: unexpected {}", e.getClass().getSimpleName());
            fail(jobId, userId, CvAnalyzer.TECHNICAL_ERROR, false);
        }
    }

    /** False if the application or the CV no longer exists. */
    private boolean save(String jobId, String userId, String applicationId, CvVersion read, Analysis analysis) {
        return Boolean.TRUE.equals(transaction.execute(status -> {
            Optional<Application> application = applications.findByIdAndUserId(applicationId, userId);
            Optional<CvVersion> cv = cvVersions.findByIdAndUserId(read.getId(), userId);
            if (application.isEmpty() || cv.isEmpty()) return false;
            // Compared with the text that the AI received, even if the CV was changed since.
            var result = analysis.result().withUnknownQuotes(
                    CvQuotes.unknownIn(analysis.result(), read.getContent()));
            CvAnalysis saved = analyses.saveAndFlush(new CvAnalysis(
                    application.get(), cv.get(), read.getName(), analysis.model(), result));
            if (jobs.succeed(jobId, saved.getId(), time.now()) == 0) status.setRollbackOnly();
            return true;
        }));
    }

    private void fail(String jobId, String userId, String error, boolean counted) {
        Integer changed = transaction.execute(status -> jobs.fail(jobId, error, time.now()));
        if (changed > 0 && !counted) giveBack(userId);
    }

    /** Jobs that a stopped server will never finish. Called before reading a status, and every hour. */
    public void failAbandoned() {
        for (Stale job : jobs.findStale(time.now().minus(ABANDONED_AFTER))) {
            fail(job.id(), job.userId(), CvAnalyzer.TECHNICAL_ERROR, false);
        }
    }

    public AnalysisJobResponse job(String userId, String jobId) {
        failAbandoned();
        return jobs.findByIdAndApplicationUserId(jobId, userId)
                .map(AnalysisJobResponse::from).orElseThrow(ApiException::notFound);
    }

    public CvAnalysisResponse get(String userId, String applicationId, String id) {
        return analyses.findByIdAndApplicationIdAndApplicationUserId(id, applicationId, userId)
                .map(CvAnalysisResponse::from).orElseThrow(ApiException::notFound);
    }

    public AnalysisQuotaResponse quota(String userId) {
        AnalysisQuota.Remaining remaining = quota.remaining(userId);
        return new AnalysisQuotaResponse(remaining.remaining(), remaining.resetAt(), analyzer.isConfigured());
    }
}
