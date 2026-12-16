package com.pfetracker.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Exceptions that the real controllers do not throw on demand. */
class ApiErrorsTest {

    @RestController
    static class Failing {
        @GetMapping("/{failure}")
        void fail(@PathVariable String failure, @RequestParam(required = false) Integer number) {
            throw switch (failure) {
                case "role" -> new AccessDeniedException("secret detail");
                case "login" -> new BadCredentialsException("secret detail");
                case "deleted" -> new ObjectOptimisticLockingFailureException("secret detail", null);
                default -> new IllegalStateException("secret detail");
            };
        }
    }

    private final MockMvc mvc =
            MockMvcBuilders.standaloneSetup(new Failing()).setControllerAdvice(new ApiErrors()).build();

    @ParameterizedTest
    @CsvSource({
        "/x?number=abc, 400, INVALID_INPUT",
        "/login, 401, UNAUTHENTICATED",
        "/role, 403, FORBIDDEN",
        "/deleted, 404, NOT_FOUND",
        "/bug, 500, INTERNAL_ERROR"
    })
    void hidesTheDetails(String path, int status, String code) throws Exception {
        // The client asked for a PDF, but the error is still JSON.
        MockHttpServletResponse response =
                mvc.perform(get(path).accept(MediaType.APPLICATION_PDF)).andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(status);
        assertThat(response.getContentType()).isEqualTo("application/json");
        assertThat(response.getContentAsString())
                .startsWith("{\"error\":{\"code\":\"" + code + "\",\"message\":\"")
                .doesNotContain("secret", "Exception", "java");
    }
}
