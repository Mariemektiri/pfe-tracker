package com.pfetracker.service;

import com.pfetracker.dto.response.StatisticsResponse;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.repository.ApplicationRepository;
import java.util.EnumMap;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Same calculation as src/lib/stats.ts. */
@Service
@Transactional(readOnly = true)
public class StatisticsService {

    private final ApplicationRepository applications;

    StatisticsService(ApplicationRepository applications) {
        this.applications = applications;
    }

    public StatisticsResponse get(String userId) {
        Map<ApplicationStatus, Long> byStatus = new EnumMap<>(ApplicationStatus.class);
        applications.countByStatus(userId).forEach(group -> byStatus.put(group.status(), group.count()));

        long total = byStatus.values().stream().mapToLong(Long::longValue).sum();
        long sent = total - byStatus.getOrDefault(ApplicationStatus.TO_APPLY, 0L);
        long replied = ApplicationStatus.REPLIED.stream()
                .mapToLong(status -> byStatus.getOrDefault(status, 0L)).sum();
        Long responseRate = sent == 0 ? null : Math.round((double) replied / sent * 100);
        return new StatisticsResponse(
                byStatus, total, sent, replied, responseRate, applications.countInterviewed(userId));
    }
}
