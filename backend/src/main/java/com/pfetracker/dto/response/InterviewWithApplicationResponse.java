package com.pfetracker.dto.response;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.pfetracker.entity.Interview;

/** An interview and the application it belongs to. In the JSON, the fields of the interview are not nested. */
public record InterviewWithApplicationResponse(
        @JsonUnwrapped InterviewResponse interview, ApplicationRefResponse application) {

    public static InterviewWithApplicationResponse from(Interview i) {
        return new InterviewWithApplicationResponse(
                InterviewResponse.from(i), ApplicationRefResponse.from(i.getApplication()));
    }
}
