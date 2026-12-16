package com.pfetracker.service;

import com.pfetracker.dto.request.InterviewCreateRequest;
import com.pfetracker.dto.request.InterviewUpdateRequest;
import com.pfetracker.dto.request.PageQuery;
import com.pfetracker.dto.response.InterviewResponse;
import com.pfetracker.dto.response.InterviewWithApplicationResponse;
import com.pfetracker.entity.Application;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.entity.Interview;
import com.pfetracker.entity.StatusChange;
import com.pfetracker.repository.ApplicationRepository;
import com.pfetracker.repository.InterviewRepository;
import com.pfetracker.repository.StatusChangeRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** An interview belongs to the owner of its application. Same rules as src/lib/data/interviews.ts. */
@Service
@Transactional(readOnly = true)
public class InterviewService {

    /** The past ones are paginated, because only they keep growing. */
    public record UserInterviews(
            List<InterviewWithApplicationResponse> upcoming, Page<InterviewWithApplicationResponse> past) {
    }

    static final Sort EARLIEST_FIRST = Sort.by("date", "id");
    private static final Sort LATEST_FIRST = Sort.by(Sort.Order.desc("date"), Sort.Order.asc("id"));

    /** An interview that has just started is still "upcoming": its link is still useful. */
    private static final Duration STILL_UPCOMING = Duration.ofHours(1);

    private static final Set<ApplicationStatus> BEFORE_INTERVIEW =
            EnumSet.of(ApplicationStatus.TO_APPLY, ApplicationStatus.APPLIED, ApplicationStatus.FOLLOWED_UP);

    private final InterviewRepository interviews;
    private final ApplicationRepository applications;
    private final StatusChangeRepository statusChanges;
    private final UserTime userTime;

    InterviewService(
            InterviewRepository interviews,
            ApplicationRepository applications,
            StatusChangeRepository statusChanges,
            UserTime userTime) {
        this.interviews = interviews;
        this.applications = applications;
        this.statusChanges = statusChanges;
        this.userTime = userTime;
    }

    public UserInterviews listAll(String userId, PageQuery pastPage) {
        Instant limit = userTime.now().minus(STILL_UPCOMING);
        return new UserInterviews(
                interviews.findByApplicationUserIdAndDateGreaterThanEqualOrderByDateAscIdAsc(userId, limit).stream()
                        .map(InterviewWithApplicationResponse::from).toList(),
                interviews.findByApplicationUserIdAndDateLessThan(userId, limit, pastPage.sortedBy(LATEST_FIRST))
                        .map(InterviewWithApplicationResponse::from));
    }

    public InterviewWithApplicationResponse get(String userId, String id) {
        return InterviewWithApplicationResponse.from(owned(userId, id));
    }

    public Page<InterviewResponse> list(String userId, String applicationId, PageQuery page) {
        ownedApplication(userId, applicationId); // "Not found" rather than an empty list.
        return interviews
                .findByApplicationIdAndApplicationUserId(applicationId, userId, page.sortedBy(EARLIEST_FIRST))
                .map(InterviewResponse::from);
    }

    @Transactional
    public InterviewResponse create(String userId, String applicationId, InterviewCreateRequest request) {
        Application application = ownedApplication(userId, applicationId);
        // Getting an interview moves the application forward, never backward.
        ApplicationStatus before = application.getStatus();
        if (BEFORE_INTERVIEW.contains(before)) {
            application.setStatus(ApplicationStatus.INTERVIEW);
            statusChanges.save(new StatusChange(application, before, ApplicationStatus.INTERVIEW));
        }
        Interview interview = new Interview(
                application, userTime.parse(userId, request.date()), request.type(), request.mode());
        Patch.apply(request.location(), interview::setLocation);
        Patch.apply(request.notes(), interview::setNotes);
        return InterviewResponse.from(interviews.saveAndFlush(interview));
    }

    @Transactional
    public InterviewResponse update(String userId, String id, InterviewUpdateRequest request) {
        Interview interview = owned(userId, id);
        Patch.apply(request.date(), date -> interview.setDate(userTime.parse(userId, date)));
        Patch.apply(request.type(), interview::setType);
        Patch.apply(request.mode(), interview::setMode);
        Patch.apply(request.location(), interview::setLocation);
        Patch.apply(request.notes(), interview::setNotes);
        interview.touch();
        return InterviewResponse.from(interviews.saveAndFlush(interview));
    }

    @Transactional
    public void delete(String userId, String id) {
        if (interviews.deleteByIdAndUserId(id, userId) == 0) throw ApiException.notFound();
    }

    private Interview owned(String userId, String id) {
        return interviews.findByIdAndApplicationUserId(id, userId).orElseThrow(ApiException::notFound);
    }

    private Application ownedApplication(String userId, String id) {
        return applications.findByIdAndUserId(id, userId).orElseThrow(ApiException::notFound);
    }
}
