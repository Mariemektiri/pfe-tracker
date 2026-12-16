package com.pfetracker.dto.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** A required e-mail address of at most 254 characters. */
@Constraint(validatedBy = Validators.EmailAddressValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
public @interface EmailAddress {

    String message() default "Adresse e-mail invalide.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
