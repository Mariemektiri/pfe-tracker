package com.pfetracker.repository;

import com.pfetracker.entity.Application;
import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.entity.InterviewMode;
import com.pfetracker.entity.InterviewType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/**
 * For the scheduled job only: the one place that reads the data of several users at once. Each row
 * carries its owner, read through the application itself, so a reminder cannot contain someone else's.
 *
 * <p>An address that is not confirmed may belong to another person: it receives nothing.
 */
public interface ReminderRepository extends Repository<Application, String> {

    record Recipient(String id, String name, String email) {
    }

    record FollowUp(
            String userId, String applicationId, String company, String position, String contact, LocalDate day) {
    }

    record PlannedInterview(
            String userId,
            String applicationId,
            String company,
            String position,
            Instant date,
            InterviewType type,
            InterviewMode mode,
            String location) {
    }

    /** May contain null: the users whose time zone is not known yet. */
    @Query("select distinct u.timeZone from User u where u.emailReminders = true and u.emailVerified is not null")
    List<String> findTimeZones();

    @Query("""
            select new com.pfetracker.repository.ReminderRepository$Recipient(u.id, u.name, u.email)
            from User u
            where u.emailReminders = true and u.emailVerified is not null
              and u.timeZone is not distinct from :timeZone
            order by u.id
            """)
    List<Recipient> findRecipients(String timeZone);

    @Query("""
            select new com.pfetracker.repository.ReminderRepository$FollowUp(
              a.userId, a.id, a.company, a.position, a.contact, a.followUpAt)
            from Application a join User u on u.id = a.userId
            where u.emailReminders = true and u.emailVerified is not null
              and u.timeZone is not distinct from :timeZone
              and a.followUpAt <= :day and a.status in :statuses
            order by a.followUpAt, a.company
            """)
    List<FollowUp> findFollowUps(String timeZone, LocalDate day, Collection<ApplicationStatus> statuses);

    @Query("""
            select new com.pfetracker.repository.ReminderRepository$PlannedInterview(
              a.userId, a.id, a.company, a.position, i.date, i.type, i.mode, i.location)
            from Interview i join i.application a join User u on u.id = a.userId
            where u.emailReminders = true and u.emailVerified is not null
              and u.timeZone is not distinct from :timeZone
              and i.date >= :from and i.date < :to and a.status <> :excluded
            order by i.date, a.followUpAt, a.company
            """)
    List<PlannedInterview> findInterviews(
            String timeZone, Instant from, Instant to, ApplicationStatus excluded);
}
