package com.pfetracker.mail;

/** Every e-mail has two versions: some readers show only the plain text. */
public record Email(String to, String subject, String text, String html) {

    /**
     * An e-mail with a personal link. Never put text typed by a user in it: the person who receives it may
     * not be the one who asked for it.
     */
    public static Email withLink(
            String to, String subject, String intro, String action, String link, String validity, String ignore) {
        String text = """
                Bonjour,

                %s

                %s (lien valable %s) :
                %s

                %s

                PFE Tracker""".formatted(intro, action, validity, link, ignore);
        String html = """
                <!doctype html>
                <html lang="fr">
                <body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#171717">
                <p>Bonjour,</p>
                <p>%s</p>
                <p><a href="%s">%s</a> (lien valable %s)</p>
                <p>%s</p>
                <p>PFE Tracker</p>
                </body>
                </html>""".formatted(intro, link, action, validity, ignore);
        return new Email(to, subject, text, html);
    }
}
