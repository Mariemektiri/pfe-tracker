package com.pfetracker.dto.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** PostgreSQL refuses the null character: without this check, it would cause an error 500. */
@Constraint(validatedBy = Validators.SafeTextValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
public @interface SafeText {

    String message() default "Caractère non autorisé.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
