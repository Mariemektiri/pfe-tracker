package com.pfetracker.repository;

import com.pfetracker.entity.StatusChange;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.Repository;

public interface StatusChangeRepository extends Repository<StatusChange, String> {

    StatusChange save(StatusChange statusChange);

    Page<StatusChange> findByApplicationIdAndApplicationUserId(
            String applicationId, String userId, Pageable page);
}
