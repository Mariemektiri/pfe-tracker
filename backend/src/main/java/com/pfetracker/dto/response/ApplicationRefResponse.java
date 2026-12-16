package com.pfetracker.dto.response;

import com.pfetracker.entity.Application;

/** Just enough to name an application and link to it. */
public record ApplicationRefResponse(String id, String company, String position) {

    public static ApplicationRefResponse from(Application a) {
        return new ApplicationRefResponse(a.getId(), a.getCompany(), a.getPosition());
    }
}
