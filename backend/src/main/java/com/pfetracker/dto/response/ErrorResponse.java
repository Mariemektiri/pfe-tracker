package com.pfetracker.dto.response;

/** The only error format of the API: {"error":{"code":"...","message":"..."}}. */
public record ErrorResponse(Error error) {

    public record Error(String code, String message) {
    }

    public static ErrorResponse of(String code, String message) {
        return new ErrorResponse(new Error(code, message));
    }
}
