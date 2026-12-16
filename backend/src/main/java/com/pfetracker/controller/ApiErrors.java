package com.pfetracker.controller;

import com.pfetracker.dto.response.ErrorResponse;
import com.pfetracker.service.ApiException;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/** Turns exceptions into the single error format of the API. */
@RestControllerAdvice
class ApiErrors {

    @ExceptionHandler
    ResponseEntity<ErrorResponse> refused(ApiException e) {
        HttpStatus status = switch (e.kind()) {
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case INVALID_INPUT -> HttpStatus.BAD_REQUEST;
            case INVALID_CREDENTIALS, UNAUTHENTICATED -> HttpStatus.UNAUTHORIZED;
            case EMAIL_TAKEN -> HttpStatus.CONFLICT;
            case TOO_MANY_REQUESTS -> HttpStatus.TOO_MANY_REQUESTS;
        };
        return error(status, e.kind().name(), e.getMessage());
    }

    @ExceptionHandler
    ResponseEntity<ErrorResponse> invalidFields(MethodArgumentNotValidException e) {
        String message = e.getFieldErrors().stream()
                .map(field -> line(field.getField(), field.getDefaultMessage()))
                .sorted().collect(Collectors.joining("\n"));
        return error(HttpStatus.BAD_REQUEST, ApiException.Kind.INVALID_INPUT.name(), message);
    }

    /** Malformed JSON, unknown field or wrong type. The details of the exception stay out of the answer. */
    @ExceptionHandler
    ResponseEntity<ErrorResponse> unreadableBody(HttpMessageNotReadableException e) {
        return error(HttpStatus.BAD_REQUEST, ApiException.Kind.INVALID_INPUT.name(), "Données invalides.");
    }

    @ExceptionHandler
    ResponseEntity<ErrorResponse> unknownRoute(NoResourceFoundException e) {
        return error(HttpStatus.NOT_FOUND, ApiException.Kind.NOT_FOUND.name(), "Élément introuvable.");
    }

    /** Same presentation as Zod in the Next.js API. */
    static String line(String field, String message) {
        return "✖ " + message + "\n  → at " + field;
    }

    private static ResponseEntity<ErrorResponse> error(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(ErrorResponse.of(code, message));
    }
}
