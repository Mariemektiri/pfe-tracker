package com.pfetracker.dto.response;

import com.pfetracker.entity.ApplicationStatus;
import java.util.Map;

/**
 * @param byStatus a status without any application is absent
 * @param sent all except TO_APPLY
 * @param responseRate in percent; null when nothing was sent, because 0 would mean "nobody answered"
 * @param interviewed applications that reached an interview, even if rejected later
 */
public record StatisticsResponse(
        Map<ApplicationStatus, Long> byStatus,
        long total,
        long sent,
        long replied,
        Long responseRate,
        long interviewed) {
}
