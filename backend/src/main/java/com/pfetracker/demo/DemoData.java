package com.pfetracker.demo;

import com.pfetracker.entity.ApplicationStatus;
import com.pfetracker.entity.CvAnalysisResult;
import com.pfetracker.entity.InterviewMode;
import com.pfetracker.entity.InterviewType;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.json.JsonMapper;

/**
 * The content of src/main/resources/demo/demo.json. Everything is invented: people, companies, offers and
 * CVs. Dates are written as a number of days from now, so the demo never gets old.
 */
record DemoData(
        String userName,
        String model, // Instead of the name of a model: no AI was called.
        List<Cv> cvVersions,
        String analyzedCv,
        String pdfTitle, // The line of the CV that each PDF replaces with its own title.
        List<DemoApplication> applications) {

    record Cv(String name, String content) {
    }

    record DemoApplication(
            String company,
            String position,
            List<Step> history,
            Integer followUpInDays,
            String offerUrl,
            String offerText,
            String contact,
            String notes,
            List<DemoInterview> interviews,
            CvAnalysisResult analysis,
            String cvUrl,
            Pdf sentCv) {

        DemoApplication {
            if (interviews == null) interviews = List.of();
        }
    }

    record Step(int daysAgo, ApplicationStatus status) {
    }

    /** @param inDays negative if the interview is over */
    record DemoInterview(
            int inDays, String time, InterviewType type, InterviewMode mode, String location, String notes) {
    }

    record Pdf(String fileName, String title) {
    }

    static DemoData read(JsonMapper json) {
        try (InputStream file = new ClassPathResource("demo/demo.json").getInputStream()) {
            return json.readValue(file, DemoData.class);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
