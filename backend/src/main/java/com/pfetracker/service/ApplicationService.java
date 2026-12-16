package com.pfetracker.service;

import com.pfetracker.dto.request.ApplicationCreateRequest;
import com.pfetracker.dto.request.ApplicationSort;
import com.pfetracker.dto.request.ApplicationUpdateRequest;
import com.pfetracker.dto.response.ApplicationDetailResponse;
import com.pfetracker.dto.response.ApplicationResponse;
import com.pfetracker.dto.response.ApplicationSummaryResponse;
import com.pfetracker.dto.response.CvAnalysisSummaryResponse;
import com.pfetracker.dto.response.InterviewResponse;
import com.pfetracker.dto.response.SentCvResponse;
import com.pfetracker.dto.response.StatusChangeResponse;
import com.pfetracker.entity.Application;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.entity.StatusChange;
import com.pfetracker.repository.ApplicationRepository;
import com.pfetracker.repository.CvAnalysisRepository;
import com.pfetracker.repository.InterviewRepository;
import com.pfetracker.repository.SentCvRepository;
import com.pfetracker.repository.StatusChangeRepository;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Same rules as src/lib/data/applications.ts. */
@Service
@Transactional(readOnly = true)
public class ApplicationService {

    private static final int FOLLOW_UP_DELAY_DAYS = 7;

    private final ApplicationRepository applications;
    private final StatusChangeRepository statusChanges;
    private final InterviewRepository interviews;
    private final CvAnalysisRepository analyses;
    private final SentCvRepository sentCvs;
    private final UserTime userTime;

    ApplicationService(
            ApplicationRepository applications,
            StatusChangeRepository statusChanges,
            InterviewRepository interviews,
            CvAnalysisRepository analyses,
            SentCvRepository sentCvs,
            UserTime userTime) {
        this.applications = applications;
        this.statusChanges = statusChanges;
        this.interviews = interviews;
        this.analyses = analyses;
        this.sentCvs = sentCvs;
        this.userTime = userTime;
    }

    /** @param status null for every status */
    public List<ApplicationSummaryResponse> list(
            String userId, ApplicationStatus status, String search, boolean onlyFollowUpDue, ApplicationSort sort) {
        LocalDate today = userTime.today(userId);
        EnumSet<ApplicationStatus> statuses =
                status == null ? EnumSet.allOf(ApplicationStatus.class) : EnumSet.of(status);
        // As today, "%" and "_" in the search text act as wildcards.
        return applications.search(userId, statuses, "%" + search + "%", sort.toSort()).stream()
                .map(row -> ApplicationSummaryResponse.from(row, today))
                .filter(application -> !onlyFollowUpDue || application.followUpDue())
                .toList();
    }

    public ApplicationDetailResponse get(String userId, String id) {
        Application application = owned(userId, id);
        return new ApplicationDetailResponse(
                ApplicationResponse.from(application),
                interviews.findByApplicationIdAndApplicationUserIdOrderByDateAsc(id, userId).stream()
                        .map(InterviewResponse::from).toList(),
                statusChanges.findByApplicationIdAndApplicationUserIdOrderByChangedAtDesc(id, userId).stream()
                        .map(StatusChangeResponse::from).toList(),
                analyses.findInfos(id, userId).stream().map(CvAnalysisSummaryResponse::from).toList(),
                sentCvs.findInfo(id, userId).map(SentCvResponse::from).orElse(null));
    }

    @Transactional
    public ApplicationResponse create(String userId, ApplicationCreateRequest request) {
        Application application = new Application(userId, request.company(), request.position());
        Patch.apply(request.offerUrl(), application::setOfferUrl);
        Patch.apply(request.offerText(), application::setOfferText);
        Patch.apply(request.status(), application::setStatus);
        Patch.apply(day(request.appliedAt()), application::setAppliedAt);
        Patch.apply(day(request.followUpAt()), application::setFollowUpAt);
        Patch.apply(request.contact(), application::setContact);
        Patch.apply(request.notes(), application::setNotes);
        Patch.apply(request.cvUrl(), application::setCvUrl);

        if (application.getStatus() == ApplicationStatus.APPLIED) {
            if (application.getAppliedAt() == null) application.setAppliedAt(userTime.today(userId));
            // Only if the field is absent: null means "no follow-up".
            if (request.followUpAt() == null) proposeFollowUp(application);
        }
        applications.saveAndFlush(application);
        statusChanges.save(new StatusChange(application, null, application.getStatus()));
        return ApplicationResponse.from(application);
    }

    @Transactional
    public ApplicationResponse update(String userId, String id, ApplicationUpdateRequest request) {
        Application application = owned(userId, id);
        ApplicationStatus before = application.getStatus();

        Patch.apply(request.company(), application::setCompany);
        Patch.apply(request.position(), application::setPosition);
        Patch.apply(request.offerUrl(), application::setOfferUrl);
        Patch.apply(request.offerText(), application::setOfferText);
        Patch.apply(request.status(), application::setStatus);
        Patch.apply(day(request.appliedAt()), application::setAppliedAt);
        Patch.apply(day(request.followUpAt()), application::setFollowUpAt);
        Patch.apply(request.contact(), application::setContact);
        Patch.apply(request.notes(), application::setNotes);
        Patch.apply(request.cvUrl(), application::setCvUrl);

        ApplicationStatus after = application.getStatus();
        if (request.status() != null && after == ApplicationStatus.APPLIED && application.getAppliedAt() == null) {
            application.setAppliedAt(userTime.today(userId));
        }
        if (after != before) {
            // The date chosen by the user always comes first.
            if (request.followUpAt() == null) adjustFollowUp(application, before, userId);
            statusChanges.save(new StatusChange(application, before, after));
        }
        application.touch();
        return ApplicationResponse.from(applications.saveAndFlush(application));
    }

    private void adjustFollowUp(Application application, ApplicationStatus before, String userId) {
        LocalDate followUp = application.getFollowUpAt();
        if (before == ApplicationStatus.TO_APPLY
                && application.getStatus() == ApplicationStatus.APPLIED
                && followUp == null) {
            proposeFollowUp(application);
        } else if (application.getStatus() == ApplicationStatus.FOLLOWED_UP
                && followUp != null
                && !followUp.isAfter(userTime.today(userId))) {
            application.setFollowUpAt(null); // The planned follow-up has just been done.
        }
    }

    private static void proposeFollowUp(Application application) {
        application.setFollowUpAt(application.getAppliedAt().plusDays(FOLLOW_UP_DELAY_DAYS));
    }

    @Transactional
    public void delete(String userId, String id) {
        if (applications.deleteByIdAndUserId(id, userId) == 0) throw ApiException.notFound();
    }

    private Application owned(String userId, String id) {
        return applications.findByIdAndUserId(id, userId).orElseThrow(ApiException::notFound);
    }

    private static Optional<LocalDate> day(Optional<String> value) {
        return value == null ? null : value.map(LocalDate::parse);
    }
}
