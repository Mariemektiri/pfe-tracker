package com.pfetracker.repository;

import com.pfetracker.entity.Application;
import com.pfetracker.entity.ApplicationStatus;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface ApplicationRepository extends Repository<Application, String> {

    record StatusCount(ApplicationStatus status, long count) {
    }

    Application save(Application application);

    /** Writes at once, so that the dates in the answer are those of the database. */
    Application saveAndFlush(Application application);

    Optional<Application> findByIdAndUserId(String id, String userId);

    List<Application> findByUserIdOrderByCreatedAtAscIdAsc(String userId);

    long countByUserId(String userId);

    /**
     * @param statuses the statuses to keep: all of them when there is no filter
     * @param pattern an ILIKE pattern: "%" when there is no search
     * @param dueBy if onlyDue, the last accepted follow-up day
     */
    @Query("""
            select new com.pfetracker.repository.ApplicationRow(
              a.id, a.userId, a.company, a.position, a.offerUrl, a.status,
              a.appliedAt, a.followUpAt, a.contact, a.cvUrl, a.createdAt, a.updatedAt)
            from Application a
            where a.userId = :userId
              and a.status in :statuses
              and (a.company ilike :pattern or a.position ilike :pattern)
              and (:onlyDue = false or a.followUpAt <= :dueBy)
            """)
    Page<ApplicationRow> search(
            String userId,
            Collection<ApplicationStatus> statuses,
            String pattern,
            boolean onlyDue,
            LocalDate dueBy,
            Pageable page);

    /** The database deletes the interviews, history, analyses and PDF (ON DELETE CASCADE). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Application a where a.id = :id and a.userId = :userId")
    int deleteByIdAndUserId(String id, String userId);

    @Query("""
            select new com.pfetracker.repository.ApplicationRepository$StatusCount(a.status, count(a))
            from Application a where a.userId = :userId group by a.status
            """)
    List<StatusCount> countByStatus(String userId);

    /**
     * Applications that reached an interview, even if rejected later. A card moved by mistake, then
     * put back to an earlier status, is not counted.
     */
    @Query("""
            select count(a) from Application a
            where a.userId = :userId and a.status in :replied
              and (exists (select 1 from StatusChange s where s.application = a and s.to = :interview)
                or exists (select 1 from Interview i where i.application = a))
            """)
    long countInterviewed(String userId, Collection<ApplicationStatus> replied, ApplicationStatus interview);

    default long countInterviewed(String userId) {
        return countInterviewed(userId, ApplicationStatus.REPLIED, ApplicationStatus.INTERVIEW);
    }
}
