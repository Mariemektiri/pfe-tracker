package com.pfetracker.dto.request;

import org.springframework.data.domain.Sort;
import org.springframework.data.domain.Sort.Direction;

/** Values of the "sort" parameter. Applications without a date always come last. */
public enum ApplicationSort {
    UPDATED_AT_DESC("updatedAt", Direction.DESC),
    CREATED_AT_DESC("createdAt", Direction.DESC),
    CREATED_AT_ASC("createdAt", Direction.ASC),
    APPLIED_AT_DESC("appliedAt", Direction.DESC),
    APPLIED_AT_ASC("appliedAt", Direction.ASC),
    FOLLOW_UP_AT_ASC("followUpAt", Direction.ASC);

    private final String field;
    private final Direction direction;

    ApplicationSort(String field, Direction direction) {
        this.field = field;
        this.direction = direction;
    }

    /** As written in the address: "updatedAt_desc". */
    public String parameter() {
        return field + "_" + direction.name().toLowerCase();
    }

    public Sort toSort() {
        return Sort.by(new Sort.Order(direction, field).nullsLast(), Sort.Order.asc("id"));
    }
}
