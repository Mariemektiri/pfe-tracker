package com.pfetracker.service;

import java.util.Optional;
import java.util.function.Consumer;

final class Patch {

    private Patch() {
    }

    /** Absent field (null): nothing changes. Erased field (empty): the setter receives null. */
    static <T> void apply(Optional<T> field, Consumer<T> setter) {
        if (field != null) setter.accept(field.orElse(null));
    }
}
