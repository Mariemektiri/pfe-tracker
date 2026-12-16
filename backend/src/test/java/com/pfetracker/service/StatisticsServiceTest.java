package com.pfetracker.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.pfetracker.dto.response.StatisticsResponse;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.repository.ApplicationRepository;
import com.pfetracker.repository.ApplicationRepository.StatusCount;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/** Same cases as tests/unit/stats.test.ts. */
@ExtendWith(MockitoExtension.class)
class StatisticsServiceTest {

    @Mock ApplicationRepository applications;
    @InjectMocks StatisticsService service;

    private StatisticsResponse statistics(Map<ApplicationStatus, Long> counts, long interviewed) {
        when(applications.countByStatus("alice")).thenReturn(
                counts.entrySet().stream().map(e -> new StatusCount(e.getKey(), e.getValue())).toList());
        when(applications.countInterviewed("alice")).thenReturn(interviewed);
        return service.get("alice");
    }

    @Test
    void withoutApplicationsThereIsNoResponseRate() {
        assertThat(statistics(Map.of(), 0)).isEqualTo(new StatisticsResponse(Map.of(), 0, 0, 0, null, 0));
    }

    @Test
    void anApplicationNotYetSentCountsOnlyInTheTotal() {
        StatisticsResponse nothingSent = statistics(Map.of(ApplicationStatus.TO_APPLY, 3L), 0);
        assertThat(nothingSent.total()).isEqualTo(3);
        assertThat(nothingSent.sent()).isZero();
        assertThat(nothingSent.responseRate()).isNull();
    }

    @Test
    void interviewsOffersAndRejectionsAreAnswers() {
        Map<ApplicationStatus, Long> counts = Map.of(
                ApplicationStatus.TO_APPLY, 2L, ApplicationStatus.APPLIED, 3L, ApplicationStatus.FOLLOWED_UP, 2L,
                ApplicationStatus.INTERVIEW, 1L, ApplicationStatus.OFFER, 1L, ApplicationStatus.REJECTED, 1L);
        // 10 in total - 2 not sent = 8; 1 + 1 + 1 = 3 answers; 3 / 8 = 37.5 %.
        assertThat(statistics(counts, 2)).isEqualTo(new StatisticsResponse(counts, 10, 8, 3, 38L, 2));
    }

    @Test
    void sentWithoutAnswerIsZeroPercent() {
        assertThat(statistics(Map.of(ApplicationStatus.APPLIED, 2L), 0).responseRate()).isZero();
        assertThat(statistics(Map.of(ApplicationStatus.REJECTED, 2L), 0).responseRate()).isEqualTo(100);
    }
}
