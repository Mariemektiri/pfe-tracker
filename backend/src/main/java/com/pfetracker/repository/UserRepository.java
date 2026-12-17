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

    /** Returns 0 if an e-mail was sent after {@code limit}, or if the address is already confirmed. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update User u set u.verificationSentAt = :now, u.updatedAt = :now
            where u.id = :id and u.emailVerified is null
              and (u.verificationSentAt is null or u.verificationSentAt < :limit)
            """)
    int reserveVerification(String id, Instant now, Instant limit);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update User u set u.verificationSentAt = null where u.id = :id")
    int releaseVerification(String id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update User u set u.emailVerified = :now, u.updatedAt = :now
            where u.id = :id and u.email = :email and u.emailVerified is null
            """)
    int confirmEmail(String id, String email, Instant now);

    /** Signs out every device. The link received by e-mail also proves that the address is right. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update User u set u.passwordHash = :passwordHash, u.sessionVersion = u.sessionVersion + 1,
              u.emailVerified = coalesce(u.emailVerified, :now), u.updatedAt = :now
            where u.id = :id and u.sessionVersion = :sessionVersion
            """)
    int changePassword(String id, int sessionVersion, String passwordHash, Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update User u set u.timeZone = :timeZone, u.updatedAt = :now where u.id = :id and u.timeZone is null")
    int setTimeZoneIfAbsent(String id, String timeZone, Instant now);

    /** The database deletes the user's other rows (ON DELETE CASCADE). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from User u where u.id = :id")
    @Transactional
    int deleteById(String id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from User u where u.demoExpiresAt <= :now")
    int deleteExpiredDemos(Instant now);
}
