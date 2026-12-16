package com.pfetracker.dto.response;

/**
 * What the page "Mes données" shows before a deletion.
 *
 * @param hasPassword if false, the deletion is confirmed with the e-mail address
 */
public record AccountSummaryResponse(String email, boolean hasPassword, long applications, long cvVersions) {
}
