package com.pfetracker.dto.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** A day written YYYY-MM-DD, between 2000 and 2100. */
@Constraint(validatedBy = Validators.DayValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
public @interface Day {

    String message() default "Date invalide.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
