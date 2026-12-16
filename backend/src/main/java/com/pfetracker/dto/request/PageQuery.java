package com.pfetracker.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/**
 * Optional "page" (from 1) and "size" parameters of a list. Without them the whole list is returned, as
 * the Next.js API does: the board needs every application at once.
 */
public record PageQuery(
        @Min(value = 1, message = "La première page est 1.")
        @Max(value = 1_000_000, message = "Page trop grande.") Integer page,
        @Min(value = 1, message = "Entre 1 et 100 éléments par page.")
        @Max(value = 100, message = "Entre 1 et 100 éléments par page.") Integer size) {

    private static final int DEFAULT_SIZE = 20;

    public static final PageQuery EVERYTHING = new PageQuery(null, null);

    public Pageable sortedBy(Sort sort) {
        if (page == null && size == null) return Pageable.unpaged(sort);
        return PageRequest.of(page == null ? 0 : page - 1, size == null ? DEFAULT_SIZE : size, sort);
    }
}
