package com.pfetracker.controller;

import com.pfetracker.dto.response.StatisticsResponse;
import com.pfetracker.security.CurrentUserId;
import com.pfetracker.service.StatisticsService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class StatisticsController {

    private final StatisticsService statistics;

    StatisticsController(StatisticsService statistics) {
        this.statistics = statistics;
    }

    @GetMapping("/api/me/stats")
    StatisticsResponse get(@CurrentUserId String userId) {
        return statistics.get(userId);
    }
}
