package com.pfetracker.repository;

import com.pfetracker.entity.CvAnalysis;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface CvAnalysisRepository extends Repository<CvAnalysis, String> {

    /** An analysis without its result, for lists. */
    record Info(String id, String cvName, Instant createdAt) {
    }

    CvAnalysis save(CvAnalysis analysis);

    CvAnalysis saveAndFlush(CvAnalysis analysis);

    List<CvAnalysis> findByApplicationUserIdOrderByCreatedAtAscIdAsc(String userId);

    @EntityGraph(attributePaths = {"application", "cvVersion"})
    Optional<CvAnalysis> findByIdAndApplicationIdAndApplicationUserId(
            String id, String applicationId, String userId);

    @Query("""
            select new com.pfetracker.repository.CvAnalysisRepository$Info(c.id, c.cvName, c.createdAt)
            from CvAnalysis c
            where c.application.id = :applicationId and c.application.userId = :userId
            order by c.createdAt desc
            """)
    List<Info> findInfos(String applicationId, String userId);
}
