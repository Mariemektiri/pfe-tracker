package com.pfetracker.service;

import static com.pfetracker.service.ApplicationServiceTest.assertNotFound;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.AdditionalAnswers.returnsFirstArg;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.pfetracker.dto.request.InterviewCreateRequest;
import com.pfetracker.dto.request.InterviewUpdateRequest;
import com.pfetracker.dto.request.PageQuery;
import com.pfetracker.dto.response.InterviewResponse;
import com.pfetracker.entity.Application;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.entity.Interview;
import com.pfetracker.entity.InterviewMode;
import com.pfetracker.entity.InterviewType;
import com.pfetracker.entity.StatusChange;
import com.pfetracker.repository.ApplicationRepository;
import com.pfetracker.repository.InterviewRepository;
import com.pfetracker.repository.StatusChangeRepository;
import com.pfetracker.service.InterviewService.UserInterviews;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.EnumSource.Mode;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

@ExtendWith(MockitoExtension.class)
class InterviewServiceTest {

    private static final String USER = "alice";
    private static final String ID = "c1";
    private static final Instant NOW = Instant.parse("2026-12-16T12:00:00Z");
    private static final Instant DATE = Instant.parse("2027-01-15T09:00:00Z");

    @Mock InterviewRepository interviews;
    @Mock ApplicationRepository applications;
    @Mock StatusChangeRepository statusChanges;
    @Mock UserTime userTime;
    @InjectMocks InterviewService service;

    @Captor ArgumentCaptor<StatusChange> change;
    @Captor ArgumentCaptor<Pageable> page;

    private final Application application = new Application(USER, "A", "B");

    @BeforeEach
    void defaults() {
        lenient().when(interviews.saveAndFlush(any())).then(returnsFirstArg());
        lenient().when(userTime.parse(USER, "2027-01-15T10:00")).thenReturn(DATE);
    }

    private InterviewResponse create() {
        return service.create(USER, ID, new InterviewCreateRequest(
                "2027-01-15T10:00", InterviewType.HR, InterviewMode.REMOTE, Optional.of("Visio"), null));
    }

    private Interview interview() {
        return new Interview(application, DATE, InterviewType.HR, InterviewMode.REMOTE);
    }

    @ParameterizedTest
    @EnumSource(value = ApplicationStatus.class, names = {"TO_APPLY", "APPLIED", "FOLLOWED_UP"})
    void anInterviewMovesTheApplicationForward(ApplicationStatus before) {
        application.setStatus(before);
        when(applications.findByIdAndUserId(ID, USER)).thenReturn(Optional.of(application));

        InterviewResponse created = create();

        assertThat(created.date()).isEqualTo(DATE);
        assertThat(created.location()).isEqualTo("Visio");
        assertThat(application.getStatus()).isEqualTo(ApplicationStatus.INTERVIEW);
        verify(statusChanges).save(change.capture());
        assertThat(change.getValue().getFrom()).isEqualTo(before);
        assertThat(change.getValue().getTo()).isEqualTo(ApplicationStatus.INTERVIEW);
    }

    @ParameterizedTest
    @EnumSource(value = ApplicationStatus.class, mode = Mode.EXCLUDE, names = {"TO_APPLY", "APPLIED", "FOLLOWED_UP"})
    void anInterviewNeverMovesTheApplicationBackward(ApplicationStatus before) {
        application.setStatus(before);
        when(applications.findByIdAndUserId(ID, USER)).thenReturn(Optional.of(application));
        create();
        assertThat(application.getStatus()).isEqualTo(before);
        verifyNoInteractions(statusChanges);
    }

    @Test
    void anUpdateChangesOnlyTheFieldsSent() {
        Interview interview = interview();
        interview.setLocation("Paris");
        when(interviews.findByIdAndApplicationUserId(ID, USER)).thenReturn(Optional.of(interview));

        InterviewResponse updated = service.update(USER, ID, new InterviewUpdateRequest(
                null, Optional.of(InterviewType.TECHNICAL), null, Optional.empty(), null));

        assertThat(updated.type()).isEqualTo(InterviewType.TECHNICAL);
        assertThat(updated.mode()).isEqualTo(InterviewMode.REMOTE);
        assertThat(updated.date()).isEqualTo(DATE);
        assertThat(updated.location()).isNull();
        verifyNoInteractions(userTime);
    }

    @Test
    void separatesUpcomingFromPastOneHourAfterTheStart() {
        Instant limit = Instant.parse("2026-12-16T11:00:00Z");
        when(userTime.now()).thenReturn(NOW);
        when(interviews.findByApplicationUserIdAndDateGreaterThanEqualOrderByDateAscIdAsc(USER, limit))
                .thenReturn(List.of(interview()));
        when(interviews.findByApplicationUserIdAndDateLessThan(eq(USER), eq(limit), page.capture()))
                .thenReturn(new PageImpl<>(List.of()));

        UserInterviews all = service.listAll(USER, new PageQuery(2, null));

        assertThat(all.upcoming()).singleElement()
                .satisfies(next -> assertThat(next.application().company()).isEqualTo("A"));
        assertThat(all.past().getContent()).isEmpty();
        assertThat(page.getValue().getOffset()).isEqualTo(20);
        assertThat(page.getValue().getSort().getOrderFor("date").getDirection()).isEqualTo(Sort.Direction.DESC);
    }

    @Test
    void anUnknownOrForeignObjectIsNotFound() {
        when(applications.findByIdAndUserId(ID, USER)).thenReturn(Optional.empty());
        when(interviews.findByIdAndApplicationUserId(ID, USER)).thenReturn(Optional.empty());
        when(interviews.deleteByIdAndUserId(ID, USER)).thenReturn(0);

        assertNotFound(this::create);
        assertNotFound(() -> service.list(USER, ID, PageQuery.EVERYTHING));
        assertNotFound(() -> service.get(USER, ID));
        assertNotFound(() -> service.update(USER, ID, new InterviewUpdateRequest(null, null, null, null, null)));
        assertNotFound(() -> service.delete(USER, ID));
        verify(interviews, never()).saveAndFlush(any());
        verifyNoInteractions(statusChanges);
    }
}
