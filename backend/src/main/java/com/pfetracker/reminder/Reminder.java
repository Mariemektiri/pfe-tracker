package com.pfetracker.reminder;

import com.pfetracker.repository.ReminderRepository.FollowUp;
import com.pfetracker.repository.ReminderRepository.PlannedInterview;
import com.pfetracker.repository.ReminderRepository.Recipient;
import java.time.LocalDate;
import java.util.List;

/**
 * What one user must be told today.
 *
 * @param day the current day for this user
 * @param timeZone the one in which the hours are written
 */
record Reminder(
        Recipient user,
        LocalDate day,
        String timeZone,
        List<FollowUp> followUpsToday,
        List<FollowUp> followUpsLate,
        List<PlannedInterview> interviews) {

    boolean isEmpty() {
        return followUpsToday.isEmpty() && followUpsLate.isEmpty() && interviews.isEmpty();
    }
}
