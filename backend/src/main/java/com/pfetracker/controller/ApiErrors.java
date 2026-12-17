package com.pfetracker.controller;

import com.pfetracker.dto.response.ErrorResponse;
import com.pfetracker.service.ApiException;
import com.pfetracker.service.ApiException.Kind;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

/**
 * Turns exceptions into the single error format of the API. The text of an unexpected exception never
 * leaves the server: it goes to the log only.
 */
@RestControllerAdvice
class ApiErrors {

    private static final Logger LOG = LoggerFactory.getLogger(ApiErrors.class);

    @ExceptionHandler
    ResponseEntity<ErrorResponse> refused(ApiException e) {
        HttpStatus status = switch (e.kind()) {
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case INVALID_INPUT, INVALID_LINK, INVALID_FILE -> HttpStatus.BAD_REQUEST;
            case INVALID_CREDENTIALS, UNAUTHENTICATED -> HttpStatus.UNAUTHORIZED;
            case EMAIL_TAKEN, ANALYSIS_RUNNING -> HttpStatus.CONFLICT;
            case TOO_MANY_REQUESTS -> HttpStatus.TOO_MANY_REQUESTS;
            case FORBIDDEN -> HttpStatus.FORBIDDEN;
            case NOT_CONFIGURED, EMAIL_NOT_SENT -> HttpStatus.SERVICE_UNAVAILABLE;
        };
        return error(status, e.kind().name(), e.getMessage());
    }

    /** A DTO refused by @Valid, in a body or in query parameters. */
    @ExceptionHandler
    ResponseEntity<ErrorResponse> invalidFields(MethodArgumentNotValidException e) {
        String message = e.getFieldErrors().stream()
                // "page=abc": Spring's own message would name Java classes.
                .map(field -> line(
                        field.getField(), field.isBindingFailure() ? "Valeur invalide." : field.getDefaultMessage()))
                .sorted().collect(Collectors.joining("\n"));
        return error(HttpStatus.BAD_REQUEST, Kind.INVALID_INPUT.name(), message);
    }

    /** Malformed JSON, unknown field or wrong type. */
    @ExceptionHandler({HttpMessageNotReadableException.class, TypeMismatchException.class})
    ResponseEntity<ErrorResponse> unreadable() {
        return forStatus(HttpStatus.BAD_REQUEST);
    }

    /** Stopped by the server before the file was read entirely (see spring.servlet.multipart). */
    @ExceptionHandler
    ResponseEntity<ErrorResponse> fileTooLarge(MaxUploadSizeExceededException e) {
        return error(HttpStatus.CONTENT_TOO_LARGE, "TOO_LARGE", "Ce fichier dépasse 2 Mo.");
    }

    /** Normally answered by Spring Security, before the controllers. Here for a check made inside one. */
    @ExceptionHandler(AuthenticationException.class)
    ResponseEntity<ErrorResponse> unauthenticated() {
        return forStatus(HttpStatus.UNAUTHORIZED);
    }

    /** The role is not allowed to do this. For someone else's object, the answer is 404. */
    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ErrorResponse> forbidden() {
        return forStatus(HttpStatus.FORBIDDEN);
    }

    /** The object was deleted by another request between the reading and the writing. */
    @ExceptionHandler(OptimisticLockingFailureException.class)
    ResponseEntity<ErrorResponse> deletedMeanwhile() {
        return forStatus(HttpStatus.NOT_FOUND);
    }

    /** No body. */
    @ExceptionHandler
    ResponseEntity<Void> wrongMethod(HttpRequestMethodNotSupportedException e) {
        return ResponseEntity.status(e.getStatusCode()).headers(e.getHeaders()).build();
    }

    @ExceptionHandler
    ResponseEntity<ErrorResponse> anythingElse(Exception e) {
        // Refusals by Spring itself: unknown address, wrong content type...
        if (e instanceof org.springframework.web.ErrorResponse known && known.getStatusCode().is4xxClientError()) {
            return forStatus(known.getStatusCode());
        }
        LOG.error("Unexpected error", e);
        return forStatus(HttpStatus.INTERNAL_SERVER_ERROR);
    }

    static ResponseEntity<ErrorResponse> forStatus(HttpStatusCode status) {
        return switch (status.value()) {
            case 401 -> error(status, Kind.UNAUTHENTICATED.name(), "Connexion requise.");
            case 403 -> error(status, Kind.FORBIDDEN.name(), "Action non autorisée.");
            case 404 -> error(status, Kind.NOT_FOUND.name(), "Élément introuvable.");
            default -> status.is4xxClientError()
                    ? error(status, Kind.INVALID_INPUT.name(), "Données invalides.")
                    : error(status, "INTERNAL_ERROR", "Une erreur est survenue. Réessayez.");
        };
    }

    /** One line per refused field, for developers: the pages show a simpler message. */
    static String line(String field, String message) {
        return "✖ " + message + "\n  → at " + field;
    }

    private static ResponseEntity<ErrorResponse> error(HttpStatusCode status, String code, String message) {
        // The type is imposed: an error is JSON even when the client asked for a PDF.
        return ResponseEntity.status(status)
                .contentType(MediaType.APPLICATION_JSON).body(ErrorResponse.of(code, message));
    }
}
