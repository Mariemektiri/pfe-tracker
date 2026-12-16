package com.pfetracker.service;

import static java.util.stream.Collectors.groupingBy;
import static java.util.stream.Collectors.toMap;

import com.pfetracker.dto.request.DeleteAccountRequest;
import com.pfetracker.dto.response.AccountExport;
import com.pfetracker.dto.response.AccountExport.ExportedAnalysis;
import com.pfetracker.dto.response.AccountExport.ExportedApplication;
import com.pfetracker.dto.response.AccountExport.LinkedAccount;
import com.pfetracker.dto.response.AccountExport.Profile;
import com.pfetracker.dto.response.AccountSummaryResponse;
import com.pfetracker.dto.response.ApplicationResponse;
import com.pfetracker.dto.response.CvVersionResponse;
import com.pfetracker.dto.response.InterviewResponse;
import com.pfetracker.dto.response.SentCvResponse;
import com.pfetracker.dto.response.StatusChangeResponse;
import com.pfetracker.entity.User;
import com.pfetracker.repository.AccountRepository;
import com.pfetracker.repository.ApplicationRepository;
import com.pfetracker.repository.CvAnalysisRepository;
import com.pfetracker.repository.CvVersionRepository;
import com.pfetracker.repository.InterviewRepository;
import com.pfetracker.repository.SentCvInfo;
import com.pfetracker.repository.SentCvRepository;
import com.pfetracker.repository.StatusChangeRepository;
import com.pfetracker.repository.UserRepository;
import com.pfetracker.security.RateLimiter;
import com.pfetracker.security.RateLimiter.Limit;
import com.pfetracker.service.ApiException.Kind;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The rights of a person over their data: read all of it, and delete all of it. */
@Service
public class AccountService {

    private final UserRepository users;
    private final AccountRepository accounts;
    private final CvVersionRepository cvVersions;
    private final ApplicationRepository applications;
    private final InterviewRepository interviews;
    private final StatusChangeRepository statusChanges;
    private final CvAnalysisRepository analyses;
    private final SentCvRepository sentCvs;
    private final RateLimiter rateLimiter;
    private final PasswordEncoder passwords;
    private final UserTime time;

    AccountService(
            UserRepository users,
            AccountRepository accounts,
            CvVersionRepository cvVersions,
            ApplicationRepository applications,
            InterviewRepository interviews,
            StatusChangeRepository statusChanges,
            CvAnalysisRepository analyses,
            SentCvRepository sentCvs,
            RateLimiter rateLimiter,
            PasswordEncoder passwords,
            UserTime time) {
        this.users = users;
        this.accounts = accounts;
        this.cvVersions = cvVersions;
        this.applications = applications;
        this.interviews = interviews;
        this.statusChanges = statusChanges;
        this.analyses = analyses;
        this.sentCvs = sentCvs;
        this.rateLimiter = rateLimiter;
        this.passwords = passwords;
        this.time = time;
    }

    @Transactional(readOnly = true)
    public AccountSummaryResponse summary(String userId) {
        User user = owner(userId);
        return new AccountSummaryResponse(
                user.getEmail(), user.getPasswordHash() != null,
                applications.countByUserId(userId), cvVersions.countByUserId(userId));
    }

    /** Not read-only: the attempt is counted in the same transaction. */
    @Transactional
    public AccountExport export(String userId) {
        if (!rateLimiter.consume(Limit.DATA_EXPORT, userId)) {
            throw new ApiException(Kind.TOO_MANY_REQUESTS, "Réessayez dans une heure.");
        }
        User user = owner(userId);
        // One query per table, then grouped here: not one query per application.
        Map<String, List<InterviewResponse>> interviewsOf =
                interviews.findByApplicationUserIdOrderByDateAscIdAsc(userId).stream()
                        .map(InterviewResponse::from).collect(groupingBy(InterviewResponse::applicationId));
        Map<String, List<StatusChangeResponse>> changesOf =
                statusChanges.findByApplicationUserIdOrderByChangedAtAscIdAsc(userId).stream()
                        .map(StatusChangeResponse::from).collect(groupingBy(StatusChangeResponse::applicationId));
        Map<String, List<ExportedAnalysis>> analysesOf =
                analyses.findByApplicationUserIdOrderByCreatedAtAscIdAsc(userId).stream()
                        .map(ExportedAnalysis::from).collect(groupingBy(ExportedAnalysis::applicationId));
        Map<String, SentCvInfo> sentCvOf = sentCvs.findInfos(userId).stream()
                .collect(toMap(SentCvInfo::applicationId, Function.identity()));

        return new AccountExport(
                time.now(),
                Profile.from(user),
                accounts.findByUserId(userId).stream().map(LinkedAccount::from).toList(),
                cvVersions.findByUserIdOrderByCreatedAtAscIdAsc(userId).stream().map(CvVersionResponse::from).toList(),
                applications.findByUserIdOrderByCreatedAtAscIdAsc(userId).stream()
                        .map(application -> {
                            String id = application.getId();
                            SentCvInfo sentCv = sentCvOf.get(id);
                            return new ExportedApplication(
                                    ApplicationResponse.from(application),
                                    interviewsOf.getOrDefault(id, List.of()),
                                    changesOf.getOrDefault(id, List.of()),
                                    analysesOf.getOrDefault(id, List.of()),
                                    sentCv == null ? null : SentCvResponse.from(sentCv));
                        }).toList());
    }

    /**
     * Being signed in is not enough: someone who finds the computer open must not be able to erase
     * everything. The database deletes the rest in the same operation (ON DELETE CASCADE).
     */
    public void delete(String userId, DeleteAccountRequest request) {
        if (!rateLimiter.consume(Limit.DELETE_ACCOUNT, userId)) {
            throw new ApiException(Kind.TOO_MANY_REQUESTS, "Trop de tentatives. Réessayez dans 15 minutes.");
        }
        User user = owner(userId);
        String confirmation = request.confirmation();
        boolean confirmed = user.getPasswordHash() != null
                ? passwords.matches(confirmation, user.getPasswordHash())
                : confirmation.strip().toLowerCase(Locale.ROOT).equals(user.getEmail());
        if (!confirmed) throw new ApiException(Kind.INVALID_INPUT, "Confirmation incorrecte.");
        users.deleteById(userId);
    }

    private User owner(String userId) {
        return users.findById(userId).orElseThrow(ApiException::notFound);
    }
}
