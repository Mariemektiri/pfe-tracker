package com.pfetracker.dto.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** An ISO date and time, with or without offset, between 2000 and 2100. */
@Constraint(validatedBy = Validators.DateTimeTextValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
public @interface DateTimeText {

    String message() default "Date et heure obligatoires.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
