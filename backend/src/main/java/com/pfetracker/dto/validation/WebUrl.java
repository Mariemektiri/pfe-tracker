package com.pfetracker.dto.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** http(s) only: a javascript: link would run code when clicked. */
@Constraint(validatedBy = Validators.WebUrlValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
public @interface WebUrl {

    String message() default "Lien invalide. Il doit commencer par http:// ou https://.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
