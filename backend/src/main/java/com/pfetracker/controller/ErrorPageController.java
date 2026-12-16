package com.pfetracker.controller;

import com.pfetracker.dto.response.ErrorResponse;
import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Errors raised before a controller is reached, which ApiErrors never sees: a malformed address, or a
 * database failure while the session is being checked. Replaces Spring Boot's own error page.
 */
@RestController
class ErrorPageController implements ErrorController {

    @RequestMapping("/error")
    ResponseEntity<ErrorResponse> error(HttpServletRequest request) {
        // Absent when someone simply opens /error.
        boolean isError = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE) instanceof Integer;
        return ApiErrors.forStatus(isError
                ? HttpStatus.valueOf((Integer) request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE))
                : HttpStatus.NOT_FOUND);
    }
}
