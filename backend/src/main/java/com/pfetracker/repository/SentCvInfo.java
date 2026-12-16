package com.pfetracker.repository;

import java.time.Instant;

/** A sent CV without the PDF itself. */
public record SentCvInfo(String applicationId, String fileName, int size, Instant addedAt) {
}
