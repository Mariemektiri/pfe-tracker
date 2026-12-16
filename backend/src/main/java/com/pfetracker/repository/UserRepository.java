package com.pfetracker.repository;

import com.pfetracker.entity.User;
import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.transaction.annotation.Transactional;

public interface UserRepository extends Repository<User, String> {

    User save(User user);

    User saveAndFlush(User user);

    Optional<User> findById(String id);

    Optional<User> findByEmail(String email);

    /** In SQL, so that two simultaneous requests both count. Signs out every device. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update User u set u.sessionVersion = u.sessionVersion + 1, u.updatedAt = :now where u.id = :id")
    int endAllSessions(String id, Instant now);

    /** The database deletes the user's other rows (ON DELETE CASCADE). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from User u where u.id = :id")
    @Transactional
    int deleteById(String id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from User u where u.demoExpiresAt <= :now")
    int deleteExpiredDemos(Instant now);
}
