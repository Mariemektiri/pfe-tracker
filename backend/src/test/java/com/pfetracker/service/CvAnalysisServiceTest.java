package com.pfetracker.service;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.pfetracker.ai.AnalysisQuota;
import com.pfetracker.ai.CvAnalyzer;
import com.pfetracker.dto.request.CvAnalysisRequest;
import com.pfetracker.entity.Application;
import com.pfetracker.entity.CvVersion;
import com.pfetracker.entity.User;
import com.pfetracker.repository.ApplicationRepository;
import com.pfetracker.repository.CvAnalysisJobRepository;
import com.pfetracker.repository.CvAnalysisRepository;
import com.pfetracker.repository.CvVersionRepository;
import com.pfetracker.repository.UserRepository;
import com.pfetracker.service.ApiException.Kind;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** The refusals, and who gets an attempt back. The complete path is in CvAnalysisTest. */
class CvAnalysisServiceTest {

    private static final CvAnalysisRequest REQUEST = new CvAnalysisRequest("cv", "offre ".repeat(30));

    ApplicationRepository applications = mock(ApplicationRepository.class);
    CvVersionRepository cvVersions = mock(CvVersionRepository.class);
    CvAnalysisJobRepository jobs = mock(CvAnalysisJobRepository.class);
    UserRepository users = mock(UserRepository.class);
    CvAnalyzer analyzer = mock(CvAnalyzer.class);
    AnalysisQuota quota = mock(AnalysisQuota.class);
    AsyncTaskExecutor executor = mock(AsyncTaskExecutor.class);
    CvAnalysisService service = new CvAnalysisService(
            applications, cvVersions, mock(CvAnalysisRepository.class), jobs, users, analyzer, quota, executor,
            new TransactionTemplate(mock(PlatformTransactionManager.class)),
            new UserTime(users, Clock.fixed(Instant.parse("2026-12-16T10:00:00Z"), ZoneOffset.UTC)));
    Application application = new Application("alice", "ACME", "Stage");
    User alice = new User("alice@example.com");

    @BeforeEach
    void everythingIsAllowed() {
        when(applications.findByIdAndUserId("app", "alice")).thenReturn(Optional.of(application));
        when(cvVersions.findByIdAndUserId("cv", "alice")).thenReturn(Optional.of(new CvVersion("alice", "n", "c")));
        when(users.findById("alice")).thenReturn(Optional.of(alice));
        when(analyzer.isConfigured()).thenReturn(true);
        when(quota.consumeUser("alice")).thenReturn(true);
        when(quota.consumeTotal()).thenReturn(true);
    }

    private void refused(Kind kind) {
        assertThatThrownBy(() -> service.start("alice", "app", REQUEST))
                .isInstanceOfSatisfying(ApiException.class, e -> org.assertj.core.api.Assertions.assertThat(e.kind())
                        .isEqualTo(kind));
        verifyNoInteractions(executor);
    }

    @Test
    void keepsTheOfferTextEvenWithoutAKey() {
        when(analyzer.isConfigured()).thenReturn(false);
        refused(Kind.NOT_CONFIGURED);
        verify(applications).save(application);
        verifyNoInteractions(quota);
    }

    @Test
    void refusesADemoBeforeCounting() {
        alice.setDemoExpiresAt(Instant.parse("2026-12-17T10:00:00Z"));
        refused(Kind.FORBIDDEN);
        verifyNoInteractions(quota);
    }

    @Test
    void theUserLosesNothingWhenTheCommonLimitIsReached() {
        when(quota.consumeTotal()).thenReturn(false);
        refused(Kind.TOO_MANY_REQUESTS);
        verify(quota).giveBackUser("alice");
        verify(quota, never()).giveBackTotal();
    }

    @Test
    void theSecondOfTwoSimultaneousRequestsIsNotCounted() {
        when(jobs.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("CvAnalysisJob_active_key"));
        refused(Kind.ANALYSIS_RUNNING);
        verify(quota).giveBackUser("alice");
        verify(quota).giveBackTotal();
    }
}
