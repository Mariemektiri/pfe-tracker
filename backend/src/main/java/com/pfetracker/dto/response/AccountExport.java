package com.pfetracker.dto.response;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.pfetracker.entity.Account;
import com.pfetracker.entity.CvAnalysis;
import com.pfetracker.entity.CvAnalysisResult;
import com.pfetracker.entity.User;
import java.time.Instant;
import java.util.List;

/**
 * Everything the application knows about a person, in one file. Same format as the Next.js export. No
 * password hash and no Google token; the PDFs are downloaded one by one from "Mes CV".
 */
public record AccountExport(
        Instant exportedAt,
        Profile profile,
        List<LinkedAccount> accounts,
        List<CvVersionResponse> cvVersions,
        List<ExportedApplication> applications) {

    public record Profile(
            String id,
            String name,
            String email,
            Instant emailVerified,
            String image,
            boolean emailReminders,
            Instant verificationSentAt,
            String timeZone,
            int sessionVersion,
            Instant demoExpiresAt,
            Instant createdAt,
            Instant updatedAt,
            boolean hasPassword) {

        public static Profile from(User u) {
            return new Profile(
                    u.getId(), u.getName(), u.getEmail(), u.getEmailVerified(), u.getImage(), u.isEmailReminders(),
                    u.getVerificationSentAt(), u.getTimeZone(), u.getSessionVersion(), u.getDemoExpiresAt(),
                    u.getCreatedAt(), u.getUpdatedAt(), u.getPasswordHash() != null);
        }
    }

    public record LinkedAccount(String provider, String providerAccountId, String scope) {

        public static LinkedAccount from(Account a) {
            return new LinkedAccount(a.getProvider(), a.getProviderAccountId(), a.getScope());
        }
    }

    public record ExportedApplication(
            @JsonUnwrapped ApplicationResponse application,
            List<InterviewResponse> interviews,
            List<StatusChangeResponse> statusChanges,
            List<ExportedAnalysis> cvAnalyses,
            SentCvResponse sentCv) {
    }

    public record ExportedAnalysis(
            String id,
            String applicationId,
            String cvVersionId,
            String cvName,
            String model,
            CvAnalysisResult result,
            Instant createdAt) {

        public static ExportedAnalysis from(CvAnalysis c) {
            return new ExportedAnalysis(
                    c.getId(), c.getApplication().getId(), c.getCvVersion() == null ? null : c.getCvVersion().getId(),
                    c.getCvName(), c.getModel(), c.getResult(), c.getCreatedAt());
        }
    }
}
