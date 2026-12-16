package com.pfetracker.dto.request;

/** Body of POST /api/auth/demo, which is optional. An unknown time zone is ignored, not refused. */
public record DemoRequest(String timeZone) {
}
