package com.pfetracker.repository;

import com.pfetracker.entity.SentCv;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface SentCvRepository extends Repository<SentCv, String> {

    /** The last three values are null when the application has only a link. */
    record ApplicationCv(
            String id, String company, String position, String cvUrl, String fileName, Integer size, Instant addedAt) {
    }

    @Query("""
            select new com.pfetracker.repository.SentCvRepository$ApplicationCv(
              a.id, a.company, a.position, a.cvUrl, s.fileName, s.size, s.addedAt)
            from Application a left join SentCv s on s.applicationId = a.id
            where a.userId = :userId and (s.applicationId is not null or a.cvUrl is not null)
            order by a.createdAt desc, a.id asc
            """)
    List<ApplicationCv> findApplicationsWithCv(String userId);

    /** The only query that reads the PDF. */
    @Query("""
            select s from SentCv s, Application a
            where a.id = s.applicationId and s.applicationId = :applicationId and a.userId = :userId
            """)
    Optional<SentCv> findFile(String applicationId, String userId);

    @Query("""
            select new com.pfetracker.repository.SentCvInfo(s.applicationId, s.fileName, s.size, s.addedAt)
            from SentCv s, Application a
            where a.id = s.applicationId and s.applicationId = :applicationId and a.userId = :userId
            """)
    Optional<SentCvInfo> findInfo(String applicationId, String userId);

    @Query("""
            select new com.pfetracker.repository.SentCvInfo(s.applicationId, s.fileName, s.size, s.addedAt)
            from SentCv s, Application a
            where a.id = s.applicationId and a.userId = :userId
            """)
    List<SentCvInfo> findInfos(String userId);

    /** Adds or replaces the PDF. Returns 0 if the application does not belong to the user. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(nativeQuery = true, value = """
            INSERT INTO "SentCv" ("applicationId", "fileName", "size", "pdf", "addedAt")
            SELECT a."id", :fileName, :size, :pdf, :addedAt
            FROM "Application" a WHERE a."id" = :applicationId AND a."userId" = :userId
            ON CONFLICT ("applicationId") DO UPDATE SET
              "fileName" = EXCLUDED."fileName", "size" = EXCLUDED."size",
              "pdf" = EXCLUDED."pdf", "addedAt" = EXCLUDED."addedAt"
            """)
    int save(String applicationId, String userId, String fileName, int size, byte[] pdf, Instant addedAt);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            delete from SentCv s where s.applicationId = :applicationId
              and exists (select 1 from Application a where a.id = s.applicationId and a.userId = :userId)
            """)
    int deleteByApplicationIdAndUserId(String applicationId, String userId);
}
