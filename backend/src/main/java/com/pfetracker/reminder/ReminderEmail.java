package com.pfetracker.reminder;

import com.pfetracker.entity.InterviewMode;
import com.pfetracker.entity.InterviewType;
import com.pfetracker.mail.Email;
import com.pfetracker.repository.ReminderRepository.FollowUp;
import com.pfetracker.repository.ReminderRepository.PlannedInterview;
import com.pfetracker.service.UserTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.web.util.HtmlUtils;

/** Text of the daily reminder. */
final class ReminderEmail {

    private static final DateTimeFormatter LONG_DAY = DateTimeFormatter.ofPattern("d MMMM uuuu", Locale.FRENCH);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    private record Section(String title, List<Item> items) {
    }

    private record Item(String url, String title, List<String> details) {
    }

    private ReminderEmail() {
    }

    static Email of(Reminder reminder, String appUrl) {
        List<Section> sections = Stream.of(
                        new Section("Relances à faire aujourd'hui",
                                reminder.followUpsToday().stream().map(f -> item(f, false, appUrl)).toList()),
                        new Section("Relances en retard",
                                reminder.followUpsLate().stream().map(f -> item(f, true, appUrl)).toList()),
                        new Section("Entretiens de demain (heure : " + reminder.timeZone() + ")",
                                reminder.interviews().stream().map(i -> item(i, reminder.timeZone(), appUrl)).toList()))
                .filter(section -> !section.items().isEmpty()).toList();
        String name = reminder.user().name();
        String greeting = name == null || name.isEmpty() ? "Bonjour," : "Bonjour " + name + ",";
        return new Email(
                reminder.user().email(), subject(reminder),
                text(greeting, sections, appUrl), html(greeting, sections, appUrl));
    }

    private static Item item(FollowUp followUp, boolean late, String appUrl) {
        List<String> details = new ArrayList<>();
        if (late) details.add("Prévue le " + LONG_DAY.format(followUp.day()));
        if (hasText(followUp.contact())) details.add("Contact : " + followUp.contact());
        return new Item(link(appUrl, followUp.applicationId()), followUp.company() + ", " + followUp.position(), details);
    }

    private static Item item(PlannedInterview interview, String timeZone, String appUrl) {
        String type = interview.type() == InterviewType.HR ? "RH" : "Technique";
        String mode = interview.mode() == InterviewMode.ONSITE ? "présentiel" : "à distance";
        List<String> details = new ArrayList<>(List.of(type + ", " + mode));
        if (hasText(interview.location())) details.add(interview.location());
        String time = TIME.format(interview.date().atZone(UserTime.zone(timeZone)));
        return new Item(link(appUrl, interview.applicationId()),
                time + ", " + interview.company() + ", " + interview.position(), details);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isEmpty();
    }

    private static String link(String appUrl, String applicationId) {
        return appUrl + "/applications/" + applicationId;
    }

    private static String subject(Reminder reminder) {
        return Stream.of(
                        count(reminder.followUpsToday().size(), "relance", "aujourd'hui"),
                        count(reminder.followUpsLate().size(), "relance", "en retard"),
                        count(reminder.interviews().size(), "entretien", "demain"))
                .filter(part -> !part.isEmpty()).collect(Collectors.joining(", "));
    }

    private static String count(int value, String word, String when) {
        return value == 0 ? "" : value + " " + word + (value > 1 ? "s " : " ") + when;
    }

    private static String text(String greeting, List<Section> sections, String appUrl) {
        Stream<String> blocks = sections.stream().map(section -> section.title() + "\n"
                + section.items().stream().map(item -> Stream.of(
                                        Stream.of("- " + item.title()), item.details().stream(), Stream.of(item.url()))
                                .flatMap(lines -> lines).collect(Collectors.joining("\n  ")))
                        .collect(Collectors.joining("\n")));
        return Stream.of(
                        Stream.of(greeting),
                        blocks,
                        Stream.of("PFE Tracker\nNe plus recevoir ce rappel : " + appUrl + "/settings"))
                .flatMap(parts -> parts).collect(Collectors.joining("\n\n"));
    }

    /** Everything the user typed is escaped: an offer called "<b>" must not change the page. */
    private static String html(String greeting, List<Section> sections, String appUrl) {
        String content = sections.stream()
                .map(section -> "<h2 style=\"font-size:17px\">" + escape(section.title()) + "</h2>\n<ul>\n"
                        + section.items().stream().map(ReminderEmail::html).collect(Collectors.joining("\n"))
                        + "\n</ul>")
                .collect(Collectors.joining("\n"));
        return """
                <!doctype html>
                <html lang="fr">
                <body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#171717">
                <p>""" + escape(greeting) + "</p>\n" + content
                + "\n<p>PFE Tracker<br><a href=\"" + escape(appUrl)
                + "/settings\">Ne plus recevoir ce rappel</a></p>\n</body>\n</html>";
    }

    private static String html(Item item) {
        return "<li style=\"margin-bottom:12px\"><a href=\"" + escape(item.url()) + "\">" + escape(item.title()) + "</a>"
                + item.details().stream().map(detail -> "<br>" + escape(detail)).collect(Collectors.joining())
                + "</li>";
    }

    private static String escape(String text) {
        return HtmlUtils.htmlEscape(text, "UTF-8");
    }
}
