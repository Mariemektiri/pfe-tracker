package com.pfetracker.service;

import com.pfetracker.dto.response.ApplicationCvResponse;
import com.pfetracker.entity.SentCv;
import com.pfetracker.entity.User;
import com.pfetracker.repository.SentCvRepository;
import com.pfetracker.repository.UserRepository;
import com.pfetracker.security.RateLimiter;
import com.pfetracker.security.RateLimiter.Limit;
import com.pfetracker.service.ApiException.Kind;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** A sent CV belongs to the owner of its application. */
@Service
public class SentCvService {

    public static final int MAX_BYTES = 2_000_000;

    private static final byte[] PDF_START = "%PDF-".getBytes(StandardCharsets.US_ASCII);
    private static final int MAX_NAME_LENGTH = 150;

    public record PdfFile(String name, byte[] content) {
    }

    private final SentCvRepository sentCvs;
    private final UserRepository users;
    private final RateLimiter rateLimiter;
    private final UserTime time;

    SentCvService(SentCvRepository sentCvs, UserRepository users, RateLimiter rateLimiter, UserTime time) {
        this.sentCvs = sentCvs;
        this.users = users;
        this.rateLimiter = rateLimiter;
        this.time = time;
    }

    /** The applications that have a PDF or a CV link, latest first. */
    @Transactional(readOnly = true)
    public List<ApplicationCvResponse> list(String userId) {
        return sentCvs.findApplicationsWithCv(userId).stream().map(ApplicationCvResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public PdfFile get(String userId, String applicationId) {
        SentCv cv = sentCvs.findFile(applicationId, userId).orElseThrow(ApiException::notFound);
        return new PdfFile(cv.getFileName(), cv.getPdf());
    }

    /** Replaces the previous file. */
    @Transactional
    public void save(String userId, String applicationId, PdfFile file) {
        byte[] pdf = file.content();
        if (pdf.length == 0) throw invalidFile("Ce fichier est vide.");
        if (pdf.length > MAX_BYTES) throw invalidFile("Ce fichier dépasse 2 Mo.");
        // The browser announces a type that anyone can forge: the first bytes are checked instead.
        if (!Arrays.equals(pdf, 0, Math.min(pdf.length, PDF_START.length), PDF_START, 0, PDF_START.length)) {
            throw invalidFile("Ce fichier n'est pas un PDF.");
        }
        User user = users.findById(userId).orElseThrow(ApiException::notFound);
        // Anonymous visitors could fill the database with files.
        if (user.getDemoExpiresAt() != null) {
            throw new ApiException(Kind.FORBIDDEN, "L'ajout de fichiers est désactivé dans la démonstration.");
        }
        if (!rateLimiter.consume(Limit.CV_UPLOAD, userId)) {
            throw new ApiException(
                    Kind.TOO_MANY_REQUESTS, "Trop de fichiers ajoutés aujourd'hui. Réessayez demain.");
        }
        if (sentCvs.save(applicationId, userId, cleanName(file.name()), pdf.length, pdf, time.now()) == 0) {
            throw ApiException.notFound();
        }
    }

    @Transactional
    public void delete(String userId, String applicationId) {
        if (sentCvs.deleteByApplicationIdAndUserId(applicationId, userId) == 0) throw ApiException.notFound();
    }

    /** Chosen by the user: no control character, no folder. */
    static String cleanName(String name) {
        // In a form, browsers and Node.js write a quotation mark as %22.
        String clean = name == null ? "" : name.replace("%22", "\"").replaceAll("[\\p{C}/\\\\]", "").strip();
        if (clean.isEmpty()) return "cv.pdf";
        return clean.substring(Math.max(0, clean.length() - MAX_NAME_LENGTH));
    }

    private static ApiException invalidFile(String message) {
        return new ApiException(Kind.INVALID_FILE, message);
    }
}
