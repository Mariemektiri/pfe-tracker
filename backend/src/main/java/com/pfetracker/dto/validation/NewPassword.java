package com.pfetracker.dto.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** A required password: 12 characters at least, 72 bytes at most. */
@Constraint(validatedBy = Validators.NewPasswordValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
public @interface NewPassword {

    String message() default "Le mot de passe doit contenir au moins 12 caractères.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
