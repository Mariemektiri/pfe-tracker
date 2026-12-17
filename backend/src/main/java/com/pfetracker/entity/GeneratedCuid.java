package com.pfetracker.entity;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.hibernate.annotations.IdGeneratorType;

/** Gives a new row an id such as cytvhtdyv653ynioreacifu0e: the database does not do it. */
@IdGeneratorType(CuidGenerator.class)
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
@interface GeneratedCuid {
}
