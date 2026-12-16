package com.pfetracker.controller;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;

/** The body stays a plain array, as before pagination existed. The total is in a header. */
final class Paged {

    /** Also listed in the CORS configuration. */
    static final String TOTAL_HEADER = "X-Total-Count";

    private Paged() {
    }

    static <T> ResponseEntity<List<T>> list(Page<T> page) {
        return withTotal(page.getContent(), page);
    }

    static <T> ResponseEntity<T> withTotal(T body, Page<?> page) {
        return ResponseEntity.ok().header(TOTAL_HEADER, String.valueOf(page.getTotalElements())).body(body);
    }
}
