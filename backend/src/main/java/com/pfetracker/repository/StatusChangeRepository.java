package com.pfetracker.repository;

import com.pfetracker.entity.StatusChange;
import java.util.List;
import org.springframework.data.repository.Repository;

public interface StatusChangeRepository extends Repository<StatusChange, String> {

    StatusChange save(StatusChange statusChange);

    List<StatusChange> findByApplicationIdAndApplicationUserIdOrderByChangedAtDesc(
            String applicationId, String userId);
}
