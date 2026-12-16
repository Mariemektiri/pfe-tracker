package com.pfetracker.repository;

import com.pfetracker.entity.CvVersion;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface CvVersionRepository extends Repository<CvVersion, String> {

    CvVersion save(CvVersion cvVersion);

    CvVersion saveAndFlush(CvVersion cvVersion);

    Optional<CvVersion> findByIdAndUserId(String id, String userId);

    List<CvVersion> findByUserIdOrderByUpdatedAtDesc(String userId);

    List<CvVersion> findByUserIdOrderByCreatedAtAscIdAsc(String userId);

    long countByUserId(String userId);

    /** The database keeps the analyses of this CV and empties their link (ON DELETE SET NULL). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from CvVersion c where c.id = :id and c.userId = :userId")
    int deleteByIdAndUserId(String id, String userId);
}
