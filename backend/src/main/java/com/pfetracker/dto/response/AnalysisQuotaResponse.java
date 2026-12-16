package com.pfetracker.dto.response;

import java.time.Instant;

/**
 * @param resetAt when all the attempts come back, or null if none has been used
 * @param configured false if the server has no key for the Claude API
 */
public record AnalysisQuotaResponse(long remaining, Instant resetAt, boolean configured) {
}
