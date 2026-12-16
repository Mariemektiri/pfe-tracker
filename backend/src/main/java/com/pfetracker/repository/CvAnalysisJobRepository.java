package com.pfetracker.repository;

import com.pfetracker.entity.CvAnalysisJob;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/**
 * Each change of status is one UPDATE that checks the previous status. It returns 0 if someone else was
 * faster, or if the job was deleted with its application: the attempt is thus given back only once.
 */
public interface CvAnalysisJobRepository extends Repository<CvAnalysisJob, String> {

    /** A job abandoned by a server that stopped. */
    record Stale(String id, String userId) {
    }

    CvAnalysisJob saveAndFlush(CvAnalysisJob job);

    Optional<CvAnalysisJob> findByIdAndApplicationUserId(String id, String userId);

    @Query("""
            select count(j) > 0 from CvAnalysisJob j
            where j.application.id = :applicationId and j.application.userId = :userId
              and j.status in (QUEUED, RUNNING)
            """)
    boolean existsActive(String applicationId, String userId);

    @Modifying
    @Query("update CvAnalysisJob j set j.status = RUNNING where j.id = :id and j.status = QUEUED")
    int start(String id);

    @Modifying
    @Query("""
            update CvAnalysisJob j set j.status = SUCCEEDED, j.analysisId = :analysisId, j.finishedAt = :now
            where j.id = :id and j.status = RUNNING
            """)
    int succeed(String id, String analysisId, Instant now);

    @Modifying
    @Query("""
            update CvAnalysisJob j set j.status = FAILED, j.error = :error, j.finishedAt = :now
            where j.id = :id and j.status in (QUEUED, RUNNING)
            """)
    int fail(String id, String error, Instant now);

    @Modifying
    @Query("delete from CvAnalysisJob j where j.id = :id and j.status = QUEUED")
    int deleteQueued(String id);

    /** For every user: only the server calls it, to repair the jobs it lost. */
    @Query("""
            select new com.pfetracker.repository.CvAnalysisJobRepository$Stale(j.id, j.application.userId)
            from CvAnalysisJob j where j.status in (QUEUED, RUNNING) and j.createdAt < :before
            """)
    List<Stale> findStale(Instant before);

    /** Nobody reads the status of an old job: the analysis itself is kept in "CvAnalysis". */
    @Modifying
    @Query("delete from CvAnalysisJob j where j.finishedAt < :before")
    int deleteFinishedBefore(Instant before);
}
