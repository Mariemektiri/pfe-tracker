package com.pfetracker.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.pfetracker.TestDatabase;
import com.pfetracker.dto.response.ApplicationDetailResponse;
import com.pfetracker.dto.response.ApplicationResponse;
import com.pfetracker.dto.response.ApplicationSummaryResponse;
import com.pfetracker.dto.response.CvAnalysisResponse;
import com.pfetracker.entity.Account;
import com.pfetracker.entity.Application;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.entity.CvAnalysis;
import com.pfetracker.entity.CvAnalysisResult;
import com.pfetracker.entity.CvAnalysisResult.Suggestion;
import com.pfetracker.entity.CvVersion;
import com.pfetracker.entity.Interview;
import com.pfetracker.entity.InterviewMode;
import com.pfetracker.entity.InterviewType;
import com.pfetracker.entity.StatusChange;
import com.pfetracker.entity.User;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.TimeZone;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Runs with the server in India (UTC+5:30), to prove that stored dates do not depend on its time zone. */
@SpringBootTest
@Import(TestDatabase.class)
@Transactional
@DirtiesContext
class RepositoryTest {

    private static final EnumSet<ApplicationStatus> ALL = EnumSet.allOf(ApplicationStatus.class);
    private static final TimeZone ORIGINAL = TimeZone.getDefault();

    @Autowired UserRepository users;
    @Autowired AccountRepository accounts;
    @Autowired RateLimitRepository rateLimits;
    @Autowired ApplicationRepository applications;
    @Autowired StatusChangeRepository statusChanges;
    @Autowired InterviewRepository interviews;
    @Autowired CvVersionRepository cvVersions;
    @Autowired SentCvRepository sentCvs;
    @Autowired CvAnalysisRepository analyses;
    @Autowired EntityManager entityManager;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;

    String alice;
    String bob;
    Application application;

    @BeforeAll
    static void serverInIndia() {
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata"));
    }

    @AfterAll
    static void restore() {
        TimeZone.setDefault(ORIGINAL);
    }

    @BeforeEach
    void twoUsers() {
        alice = users.save(new User("alice@example.com")).getId();
        bob = users.save(new User("bob@example.com")).getId();
        application = applications.save(new Application(alice, "Société Générale", "Stage Java"));
        reload();
    }

    /** Sends the changes to the database and forgets the objects, so that the next read is a real one. */
    private void reload() {
        entityManager.flush();
        entityManager.clear();
    }

    @Test
    void generatesIdsLikePrisma() {
        assertThat(application.getId()).matches("^c[a-z0-9]{8,40}$").hasSize(25);
        assertThat(application.getCreatedAt()).isEqualTo(application.getUpdatedAt());
    }

    @Test
    void readsARowWrittenByPrisma() {
        // Literal values, as in a database filled by the Next.js application.
        jdbc.update("""
                insert into "Application" ("id","userId","company","position","status","appliedAt","createdAt","updatedAt")
                values ('cmxqlsfmj0015k4ut3fn1m49z', ?, 'A', 'B', 'FOLLOWED_UP', '2026-12-16',
                        '2026-12-16 20:49:06.332', '2026-12-16 20:49:06')""", alice);
        jdbc.update("""
                insert into "StatusChange" ("id","applicationId","to")
                values ('init_cmxqlsfmj0015k4ut3fn1m49z', 'cmxqlsfmj0015k4ut3fn1m49z', 'TO_APPLY')""");

        Application read = applications.findByIdAndUserId("cmxqlsfmj0015k4ut3fn1m49z", alice).orElseThrow();

        assertThat(read.getStatus()).isEqualTo(ApplicationStatus.FOLLOWED_UP);
        assertThat(json.writeValueAsString(ApplicationResponse.from(read))).isEqualTo(
                "{\"id\":\"cmxqlsfmj0015k4ut3fn1m49z\",\"userId\":\"" + alice + "\",\"company\":\"A\","
                + "\"position\":\"B\",\"offerUrl\":null,\"offerText\":null,\"status\":\"FOLLOWED_UP\","
                + "\"appliedAt\":\"2026-12-16T00:00:00.000Z\",\"followUpAt\":null,\"contact\":null,\"notes\":null,"
                + "\"cvUrl\":null,\"createdAt\":\"2026-12-16T20:49:06.332Z\",\"updatedAt\":\"2026-12-16T20:49:06.000Z\"}");
        assertThat(statusChanges.findByApplicationIdAndApplicationUserId(read.getId(), alice, Pageable.unpaged()))
                .singleElement().satisfies(change -> assertThat(change.getId()).startsWith("init_"));
    }

    @Test
    void writesDatesInUtc() {
        User user = users.findById(alice).orElseThrow();
        user.setEmailVerified(Instant.parse("2026-12-16T22:30:00.123Z"));
        Application mine = applications.findByIdAndUserId(application.getId(), alice).orElseThrow();
        mine.setAppliedAt(LocalDate.parse("2026-12-16"));
        interviews.save(new Interview(
                mine, Instant.parse("2027-01-15T09:00:00Z"), InterviewType.HR, InterviewMode.REMOTE));
        reload();

        assertThat(jdbc.queryForObject(
                        "select \"emailVerified\"::text from \"User\" where id = ?", String.class, alice))
                .isEqualTo("2026-12-16 22:30:00.123");
        assertThat(jdbc.queryForObject("select \"appliedAt\"::text from \"Application\"", String.class))
                .isEqualTo("2026-12-16");
        assertThat(jdbc.queryForObject(
                        "select (\"date\" at time zone 'UTC')::text from \"Interview\"", String.class))
                .isEqualTo("2027-01-15 09:00:00");
        assertThat(users.findById(alice).orElseThrow().getEmailVerified())
                .isEqualTo("2026-12-16T22:30:00.123Z");
    }

    @Test
    void hidesEverythingFromAnotherUser() {
        String id = application.getId();
        Application mine = applications.findByIdAndUserId(id, alice).orElseThrow();
        Instant date = Instant.parse("2027-01-15T09:00:00Z");
        String interview = interviews.save(
                new Interview(mine, date, InterviewType.HR, InterviewMode.REMOTE)).getId();
        mine.setStatus(ApplicationStatus.INTERVIEW);
        statusChanges.save(new StatusChange(mine, null, ApplicationStatus.INTERVIEW));
        CvVersion cv = cvVersions.save(new CvVersion(alice, "CV", "text"));
        String analysis = analyses.save(new CvAnalysis(mine, cv, "CV", "model", result())).getId();
        sentCvs.save(id, alice, "cv.pdf", 5, "%PDF-".getBytes(), Instant.now());
        reload();

        assertThat(applications.findByIdAndUserId(id, bob)).isEmpty();
        assertThat(applications.search(bob, ALL, "%", false, null, Pageable.unpaged())).isEmpty();
        assertThat(applications.countByStatus(bob)).isEmpty();
        assertThat(applications.countInterviewed(bob)).isZero();
        assertThat(applications.deleteByIdAndUserId(id, bob)).isZero();
        assertThat(statusChanges.findByApplicationIdAndApplicationUserId(id, bob, Pageable.unpaged())).isEmpty();
        assertThat(interviews.findByIdAndApplicationUserId(interview, bob)).isEmpty();
        assertThat(interviews.findByApplicationIdAndApplicationUserId(id, bob, Pageable.unpaged())).isEmpty();
        assertThat(interviews.findByApplicationUserIdAndDateGreaterThanEqualOrderByDateAscIdAsc(bob, date)).isEmpty();
        assertThat(interviews.findByApplicationUserIdAndDateLessThan(bob, date.plusSeconds(1), Pageable.unpaged()))
                .isEmpty();
        assertThat(interviews.deleteByIdAndUserId(interview, bob)).isZero();
        assertThat(cvVersions.findByIdAndUserId(cv.getId(), bob)).isEmpty();
        assertThat(cvVersions.findByUserIdOrderByUpdatedAtDesc(bob)).isEmpty();
        assertThat(cvVersions.deleteByIdAndUserId(cv.getId(), bob)).isZero();
        assertThat(sentCvs.findFile(id, bob)).isEmpty();
        assertThat(sentCvs.findInfo(id, bob)).isEmpty();
        assertThat(sentCvs.save(id, bob, "x.pdf", 1, new byte[1], Instant.now())).isZero();
        assertThat(sentCvs.deleteByApplicationIdAndUserId(id, bob)).isZero();
        assertThat(analyses.findByIdAndApplicationIdAndApplicationUserId(analysis, id, bob)).isEmpty();
        assertThat(analyses.findInfos(id, bob)).isEmpty();

        // The same calls work for the owner, so the checks above prove something.
        assertThat(applications.search(alice, ALL, "%", false, null, Pageable.unpaged())).hasSize(1);
        assertThat(applications.countInterviewed(alice)).isEqualTo(1);
        assertThat(statusChanges.findByApplicationIdAndApplicationUserId(id, alice, Pageable.unpaged())).hasSize(1);
        assertThat(interviews.findByIdAndApplicationUserId(interview, alice)).isPresent();
        assertThat(interviews.findByApplicationIdAndApplicationUserId(id, alice, Pageable.unpaged())).hasSize(1);
        assertThat(interviews.findByApplicationUserIdAndDateGreaterThanEqualOrderByDateAscIdAsc(alice, date)).hasSize(1);
        assertThat(interviews.findByApplicationUserIdAndDateLessThan(alice, date.plusSeconds(1), Pageable.unpaged()))
                .hasSize(1);
        assertThat(sentCvs.findFile(id, alice)).isPresent();
        assertThat(sentCvs.findInfo(id, alice)).hasValueSatisfying(
                info -> assertThat(info.fileName()).isEqualTo("cv.pdf"));
        assertThat(analyses.findInfos(id, alice)).hasSize(1);
        assertThat(sentCvs.deleteByApplicationIdAndUserId(id, alice)).isEqualTo(1);
        assertThat(interviews.deleteByIdAndUserId(interview, alice)).isEqualTo(1);
        assertThat(applications.deleteByIdAndUserId(id, alice)).isEqualTo(1);
    }

    @Test
    void searchesAndSortsWithMissingDatesLast() {
        Application dated = new Application(alice, "Beta", "Stage C++");
        dated.setStatus(ApplicationStatus.APPLIED);
        dated.setFollowUpAt(LocalDate.parse("2026-12-10"));
        applications.save(dated);
        reload();

        Sort byFollowUp = Sort.by(Sort.Order.asc("followUpAt").nullsLast(), Sort.Order.asc("id"));
        Sort byFollowUpDesc = Sort.by(Sort.Order.desc("followUpAt").nullsLast(), Sort.Order.asc("id"));
        assertThat(applications.search(alice, ALL, "%", false, null, Pageable.unpaged(byFollowUp)))
                .extracting(ApplicationRow::company).containsExactly("Beta", "Société Générale");
        assertThat(applications.search(alice, ALL, "%", false, null, Pageable.unpaged(byFollowUpDesc)))
                .extracting(ApplicationRow::company).containsExactly("Beta", "Société Générale");
        assertThat(applications.search(alice, ALL, "%SOCIÉTÉ%", false, null, Pageable.unpaged())).hasSize(1);
        assertThat(applications.search(alice, ALL, "%c++%", false, null, Pageable.unpaged())).hasSize(1);

        ApplicationRow row = applications
                .search(alice, EnumSet.of(ApplicationStatus.APPLIED), "%", false, null, Pageable.unpaged()).getContent().get(0);
        assertThat(ApplicationSummaryResponse.from(row, LocalDate.parse("2026-12-10")).followUpDue()).isTrue();
        assertThat(ApplicationSummaryResponse.from(row, LocalDate.parse("2026-12-09")).followUpDue()).isFalse();
    }

    @Test
    void replacesThePdfAndDeletesWithTheUser() {
        String id = application.getId();
        sentCvs.save(id, alice, "a.pdf", 5, "%PDF-".getBytes(), Instant.now());
        sentCvs.save(id, alice, "b.pdf", 6, "%PDF-2".getBytes(), Instant.now());
        assertThat(sentCvs.findFile(id, alice).orElseThrow().getPdf()).isEqualTo("%PDF-2".getBytes());

        accounts.save(new Account(alice, "oidc", "google", "123"));
        reload();
        assertThat(accounts.findByProviderAndProviderAccountId("google", "123")).isPresent();

        assertThat(users.deleteById(alice)).isEqualTo(1);
        for (String table : List.of("Application", "SentCv", "Account")) {
            assertThat(jdbc.queryForObject("select count(*) from \"" + table + "\"", Long.class)).isZero();
        }
        assertThat(users.findByEmail("bob@example.com")).isPresent();
    }

    @Test
    void keepsAnAnalysisWhenItsCvIsDeleted() {
        CvVersion cv = cvVersions.save(new CvVersion(alice, "CV Java", "text"));
        Application mine = applications.findByIdAndUserId(application.getId(), alice).orElseThrow();
        String id = analyses.save(new CvAnalysis(mine, cv, "CV Java", "model", result())).getId();
        reload();

        assertThat(cvVersions.deleteByIdAndUserId(cv.getId(), alice)).isEqualTo(1);

        CvAnalysis read = analyses
                .findByIdAndApplicationIdAndApplicationUserId(id, application.getId(), alice).orElseThrow();
        assertThat(read.getResult()).isEqualTo(result());
        assertThat(CvAnalysisResponse.from(read).cvVersion()).isNull();
        // Null values must be written: the frontend refuses a missing key.
        assertThat(jdbc.queryForObject("select jsonb_exists(\"result\", 'notice') from \"CvAnalysis\"", Boolean.class))
                .isTrue();
    }

    @Test
    void touchMovesTheUpdateDateWithoutAnyOtherChange() {
        jdbc.update("update \"Application\" set \"updatedAt\" = '2026-01-01'");
        applications.findByIdAndUserId(application.getId(), alice).orElseThrow().touch();
        reload();
        assertThat(applications.findByIdAndUserId(application.getId(), alice).orElseThrow().getUpdatedAt())
                .isAfter("2026-12-01T00:00:00Z");
    }

    @Test
    void signsOutEveryDevice() {
        assertThat(users.endAllSessions(alice, Instant.now())).isEqualTo(1);
        assertThat(users.findById(alice).orElseThrow().getSessionVersion()).isEqualTo(1);
        assertThat(users.findById(bob).orElseThrow().getSessionVersion()).isZero();
    }

    @Test
    void countsAttempts() {
        assertThat(rateLimits.consume("k", 60)).isEqualTo(1);
        assertThat(rateLimits.consume("k", 60)).isEqualTo(2);
        assertThat(rateLimits.findByKeyAndResetAtAfter("k", Instant.now())).isPresent();

        jdbc.update("update \"RateLimit\" set \"resetAt\" = now() - interval '1 second'");
        assertThat(rateLimits.consume("k", 60)).as("new period").isEqualTo(1);
        assertThat(rateLimits.deleteExpired(Instant.now().plusSeconds(120))).isEqualTo(1);
    }

    @Test
    void writesTheDetailWithoutNesting() {
        String body = json.writeValueAsString(new ApplicationDetailResponse(
                ApplicationResponse.from(application), List.of(), List.of(), List.of(), null));
        assertThat(body).startsWith("{\"id\":\"" + application.getId() + "\"")
                .endsWith("\"interviews\":[],\"statusChanges\":[],\"cvAnalyses\":[],\"sentCv\":null}");
    }

    private static CvAnalysisResult result() {
        Suggestion suggestion = new Suggestion(null, "Développeur Java", "raison", List.of("extrait"));
        return new CvAnalysisResult(null, List.of(), List.of(), suggestion, suggestion, List.of(), List.of());
    }

    /** Two requests at once: one changes the status while the other, started earlier, changes the notes. */
    @Test
    void writesOnlyTheChangedColumns() {
        Application mine = applications.findByIdAndUserId(application.getId(), alice).orElseThrow();
        jdbc.update("update \"Application\" set \"status\" = 'OFFER' where \"id\" = ?", mine.getId());
        mine.setNotes("New note");
        reload();

        Application read = applications.findByIdAndUserId(application.getId(), alice).orElseThrow();
        assertThat(read.getNotes()).isEqualTo("New note");
        assertThat(read.getStatus()).isEqualTo(ApplicationStatus.OFFER);
    }
}
