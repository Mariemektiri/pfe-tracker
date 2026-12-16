package com.pfetracker.dto.response;

import java.util.List;

/** The interviews page: the next ones, nearest first, and the past ones, latest first. */
public record InterviewsResponse(
        List<InterviewWithApplicationResponse> upcoming, List<InterviewWithApplicationResponse> past) {
}
