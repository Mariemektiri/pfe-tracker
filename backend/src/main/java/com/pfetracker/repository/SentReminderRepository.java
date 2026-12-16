package com.pfetracker.repository;

import com.pfetracker.entity.SentReminder;
import java.time.LocalDate;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface SentReminderRepository extends Repository<SentReminder, SentReminder.Key> {

    /** Returns 0 if the reminder of this day was already sent, or is being sent. */
    @Modifying
    @Query(nativeQuery = true, value = """
            INSERT INTO "SentReminder" ("userId", "day") VALUES (:userId, :day) ON CONFLICT DO NOTHING
            """)
    int reserve(String userId, LocalDate day);

    @Modifying
    @Query("delete from SentReminder s where s.userId = :userId and s.day = :day")
    int release(String userId, LocalDate day);

    @Modifying
    @Query("delete from SentReminder s where s.day < :day")
    int deleteBefore(LocalDate day);
}
