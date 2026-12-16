package com.pfetracker.repository;

import com.pfetracker.entity.Interview;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/** {@code ApplicationUserId} in a name means "application.userId": the owner of the application. */
public interface InterviewRepository extends Repository<Interview, String> {

    Interview save(Interview interview);

    Interview saveAndFlush(Interview interview);

    // EntityGraph: loads the application in the same query, not one query per interview.
    @EntityGraph(attributePaths = "application")
    Optional<Interview> findByIdAndApplicationUserId(String id, String userId);

    Page<Interview> findByApplicationIdAndApplicationUserId(String applicationId, String userId, Pageable page);

    List<Interview> findByApplicationUserIdOrderByDateAscIdAsc(String userId);

    @EntityGraph(attributePaths = "application")
    List<Interview> findByApplicationUserIdAndDateGreaterThanEqualOrderByDateAscIdAsc(String userId, Instant limit);

    @EntityGraph(attributePaths = "application")
    Page<Interview> findByApplicationUserIdAndDateLessThan(String userId, Instant limit, Pageable page);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Interview i where i.id = :id and i.application.userId = :userId")
    int deleteByIdAndUserId(String id, String userId);
}
