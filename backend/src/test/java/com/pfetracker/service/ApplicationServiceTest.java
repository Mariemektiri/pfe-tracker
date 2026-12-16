package com.pfetracker.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.AdditionalAnswers.returnsFirstArg;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.pfetracker.dto.request.ApplicationCreateRequest;
import com.pfetracker.dto.request.ApplicationSort;
import com.pfetracker.dto.request.ApplicationUpdateRequest;
import com.pfetracker.dto.request.PageQuery;
import com.pfetracker.dto.response.ApplicationResponse;
import com.pfetracker.entity.Application;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.entity.StatusChange;
import com.pfetracker.repository.ApplicationRepository;
import com.pfetracker.repository.ApplicationRow;
import com.pfetracker.repository.CvAnalysisRepository;
import com.pfetracker.repository.InterviewRepository;
import com.pfetracker.repository.SentCvRepository;
import com.pfetracker.repository.StatusChangeRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

/** The rules alone: no Spring, no database. */
@ExtendWith(MockitoExtension.class)
class ApplicationServiceTest {

    private static final LocalDate TODAY = LocalDate.parse("2026-12-16");
    private static final String USER = "alice";
    private static final String ID = "c1";

    @Mock ApplicationRepository applications;
    @Mock StatusChangeRepository statusChanges;
    @Mock InterviewRepository interviews;
    @Mock CvAnalysisRepository analyses;
    @Mock SentCvRepository sentCvs;
    @Mock UserTime userTime;
    @InjectMocks ApplicationService service;

    @Captor ArgumentCaptor<StatusChange> change;
    @Captor ArgumentCaptor<Pageable> page;

    @BeforeEach
    void defaults() {
        lenient().when(userTime.today(USER)).thenReturn(TODAY);
        lenient().when(applications.saveAndFlush(any())).then(returnsFirstArg());
    }

    private static Instant midnight(String day) {
        return Instant.parse(day + "T00:00:00Z");
    }

    private ApplicationResponse create(
            ApplicationStatus status, Optional<String> appliedAt, Optional<String> followUpAt) {
        return service.create(USER, new ApplicationCreateRequest(
                "A", "B", null, null, status == null ? null : Optional.of(status), appliedAt, followUpAt,
                null, null, null));
    }

    private Application existing(ApplicationStatus status) {
        Application application = new Application(USER, "A", "B");
        application.setStatus(status);
        when(applications.findByIdAndUserId(ID, USER)).thenReturn(Optional.of(application));
        return application;
    }

    private ApplicationResponse moveTo(ApplicationStatus status, Optional<String> followUpAt) {
        return service.update(USER, ID, new ApplicationUpdateRequest(
                null, null, null, null, Optional.of(status), null, followUpAt, null, null, null));
    }

    private void assertRecorded(ApplicationStatus from, ApplicationStatus to) {
        verify(statusChanges).save(change.capture());
        assertThat(change.getValue().getFrom()).isEqualTo(from);
        assertThat(change.getValue().getTo()).isEqualTo(to);
    }

    @Test
    void createsForTheSignedInUserAndStartsTheHistory() {
        ApplicationResponse created = create(null, null, null);
        assertThat(created.userId()).isEqualTo(USER);
        assertThat(created.status()).isEqualTo(ApplicationStatus.TO_APPLY);
        assertThat(created.appliedAt()).isNull();
        assertThat(created.followUpAt()).isNull();
        assertRecorded(null, ApplicationStatus.TO_APPLY);
    }

    @Test
    void applyingProposesAFollowUpSevenDaysLater() {
        ApplicationResponse today = create(ApplicationStatus.APPLIED, null, null);
        assertThat(today.appliedAt()).isEqualTo(midnight("2026-12-16"));
        assertThat(today.followUpAt()).isEqualTo(midnight("2026-12-23"));

        assertThat(create(ApplicationStatus.APPLIED, Optional.of("2026-12-28"), null).followUpAt())
                .isEqualTo(midnight("2027-01-04"));
    }

    @Test
    void theUserCanRefuseOrChooseTheFollowUp() {
        assertThat(create(ApplicationStatus.APPLIED, null, Optional.empty()).followUpAt()).isNull();
        assertThat(create(ApplicationStatus.APPLIED, null, Optional.of("2027-02-01")).followUpAt())
                .isEqualTo(midnight("2027-02-01"));
    }

    @Test
    void movingToAppliedFillsTheDatesAndTheHistory() {
        existing(ApplicationStatus.TO_APPLY);
        ApplicationResponse moved = moveTo(ApplicationStatus.APPLIED, null);
        assertThat(moved.appliedAt()).isEqualTo(midnight("2026-12-16"));
        assertThat(moved.followUpAt()).isEqualTo(midnight("2026-12-23"));
        assertRecorded(ApplicationStatus.TO_APPLY, ApplicationStatus.APPLIED);
    }

    @Test
    void movingToAppliedKeepsTheDatesAlreadyChosen() {
        Application application = existing(ApplicationStatus.TO_APPLY);
        application.setAppliedAt(TODAY.minusDays(3));
        application.setFollowUpAt(TODAY.plusDays(1));
        ApplicationResponse moved = moveTo(ApplicationStatus.APPLIED, null);
        assertThat(moved.appliedAt()).isEqualTo(midnight("2026-12-13"));
        assertThat(moved.followUpAt()).isEqualTo(midnight("2026-12-17"));
    }

    @Test
    void goingBackToAppliedProposesNothing() {
        existing(ApplicationStatus.INTERVIEW);
        assertThat(moveTo(ApplicationStatus.APPLIED, null).followUpAt()).isNull();
    }

    @Test
    void followingUpClearsADateThatHasArrived() {
        existing(ApplicationStatus.APPLIED).setFollowUpAt(TODAY);
        assertThat(moveTo(ApplicationStatus.FOLLOWED_UP, null).followUpAt()).isNull();
    }

    @Test
    void followingUpKeepsAFutureDateAndTheChoiceOfTheUser() {
        Application application = existing(ApplicationStatus.APPLIED);
        application.setFollowUpAt(TODAY.plusDays(1));
        assertThat(moveTo(ApplicationStatus.FOLLOWED_UP, null).followUpAt()).isEqualTo(midnight("2026-12-17"));

        application.setStatus(ApplicationStatus.APPLIED);
        assertThat(moveTo(ApplicationStatus.FOLLOWED_UP, Optional.of("2026-12-16")).followUpAt())
                .isEqualTo(midnight("2026-12-16"));
    }

    @Test
    void theSameStatusIsNotAChange() {
        existing(ApplicationStatus.OFFER);
        moveTo(ApplicationStatus.OFFER, null);
        verifyNoInteractions(statusChanges);
    }

    @Test
    void anUpdateChangesOnlyTheFieldsSent() {
        Application application = existing(ApplicationStatus.TO_APPLY);
        application.setContact("Alex");
        application.setNotes("Note");
        ApplicationResponse updated = service.update(USER, ID, new ApplicationUpdateRequest(
                null, null, null, null, null, null, null, Optional.empty(), null, null));
        assertThat(updated.contact()).as("erased").isNull();
        assertThat(updated.notes()).as("absent").isEqualTo("Note");
        assertThat(updated.updatedAt()).isNotNull();
    }

    @Test
    void listsOnePageWithTheRequestedFilters() {
        when(applications.search(any(), any(), any(), anyBoolean(), any(), any())).thenReturn(new PageImpl<>(
                List.of(row(ApplicationStatus.APPLIED, TODAY), row(ApplicationStatus.OFFER, TODAY))));

        var result = service.list(
                USER, ApplicationStatus.APPLIED, "java", false, ApplicationSort.CREATED_AT_ASC, new PageQuery(3, 10));

        assertThat(result.getContent()).extracting("followUpDue").containsExactly(true, false);
        verify(applications).search(
                eq(USER), eq(EnumSet.of(ApplicationStatus.APPLIED)), eq("%java%"), eq(false), eq(TODAY),
                page.capture());
        assertThat(page.getValue().getOffset()).as("pages start at 1").isEqualTo(20);
        assertThat(page.getValue().getPageSize()).isEqualTo(10);
        assertThat(page.getValue().getSort()).isEqualTo(ApplicationSort.CREATED_AT_ASC.toSort());
    }

    @Test
    void followUpsDueAreFilteredByTheDatabase() {
        when(applications.search(any(), any(), any(), anyBoolean(), any(), any()))
                .thenReturn(new PageImpl<>(List.of()));
        service.list(USER, null, "", true, ApplicationSort.UPDATED_AT_DESC, PageQuery.EVERYTHING);
        verify(applications).search(
                eq(USER), eq(EnumSet.of(ApplicationStatus.APPLIED, ApplicationStatus.FOLLOWED_UP)), eq("%%"),
                eq(true), eq(TODAY), page.capture());
        assertThat(page.getValue().isUnpaged()).as("without parameters: the whole list").isTrue();
    }

    private static ApplicationRow row(ApplicationStatus status, LocalDate followUpAt) {
        return new ApplicationRow(
                ID, USER, "A", "B", null, status, null, followUpAt, null, null, Instant.EPOCH, Instant.EPOCH);
    }

    @Test
    void anUnknownOrForeignApplicationIsNotFound() {
        // The repository finds nothing in both cases: its query contains the user.
        when(applications.findByIdAndUserId(ID, USER)).thenReturn(Optional.empty());
        when(applications.deleteByIdAndUserId(ID, USER)).thenReturn(0);

        assertNotFound(() -> service.get(USER, ID));
        assertNotFound(() -> service.statusChanges(USER, ID, PageQuery.EVERYTHING));
        assertNotFound(() -> moveTo(ApplicationStatus.OFFER, null));
        assertNotFound(() -> service.delete(USER, ID));
        verify(applications, never()).saveAndFlush(any());
        verifyNoInteractions(statusChanges, interviews, analyses, sentCvs);
    }

    static void assertNotFound(ThrowingCallable call) {
        assertThatExceptionOfType(ApiException.class).isThrownBy(call)
                .satisfies(e -> assertThat(e.kind()).isEqualTo(ApiException.Kind.NOT_FOUND));
    }
}
