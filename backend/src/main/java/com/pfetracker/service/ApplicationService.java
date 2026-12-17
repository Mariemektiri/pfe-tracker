package com.pfetracker.service;

import com.pfetracker.dto.request.ApplicationCreateRequest;
import com.pfetracker.dto.request.ApplicationSort;
import com.pfetracker.dto.request.ApplicationUpdateRequest;
import com.pfetracker.dto.request.PageQuery;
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
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The rules of an application: dates filled in by a change of status, history, follow-ups. */
@Service
@Transactional(readOnly = true)
public class ApplicationService {

    private static final int FOLLOW_UP_DELAY_DAYS = 7;
    private static final Sort LATEST_FIRST = Sort.by(Sort.Order.desc("changedAt"), Sort.Order.asc("id"));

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
    public Page<ApplicationSummaryResponse> list(
            String userId,
            ApplicationStatus status,
            String search,
            boolean onlyFollowUpDue,
            ApplicationSort sort,
            PageQuery page) {
        LocalDate today = userTime.today(userId);
        EnumSet<ApplicationStatus> statuses =
                status == null ? EnumSet.allOf(ApplicationStatus.class) : EnumSet.of(status);
        // Filtered by the database, not here: otherwise the pages would have missing lines.
        if (onlyFollowUpDue) statuses.retainAll(ApplicationStatus.AWAITING_REPLY);
        // As today, "%" and "_" in the search text act as wildcards.
        return applications
                .search(userId, statuses, "%" + search + "%", onlyFollowUpDue, today, page.sortedBy(sort.toSort()))
                .map(row -> ApplicationSummaryResponse.from(row, today));
    }

    public ApplicationDetailResponse get(String userId, String id) {
        Application application = owned(userId, id);
        return new ApplicationDetailResponse(
                ApplicationResponse.from(application),
                interviews.findByApplicationIdAndApplicationUserId(
                                id, userId, PageQuery.EVERYTHING.sortedBy(InterviewService.EARLIEST_FIRST))
                        .map(InterviewResponse::from).getContent(),
                history(id, userId, PageQuery.EVERYTHING).getContent(),
                analyses.findInfos(id, userId).stream().map(CvAnalysisSummaryResponse::from).toList(),
                sentCvs.findInfo(id, userId).map(SentCvResponse::from).orElse(null));
    }

    /** Every change of status, latest first. The oldest line is the creation. */
    public Page<StatusChangeResponse> statusChanges(String userId, String id, PageQuery page) {
        owned(userId, id); // "Not found" rather than an empty list.
        return history(id, userId, page);
    }

    private Page<StatusChangeResponse> history(String id, String userId, PageQuery page) {
        return statusChanges.findByApplicationIdAndApplicationUserId(id, userId, page.sortedBy(LATEST_FIRST))
                .map(StatusChangeResponse::from);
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
