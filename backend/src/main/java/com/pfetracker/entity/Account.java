package com.pfetracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;

/** Link between a user and their Google identity. The token columns (access_token, refresh_token...) are left out on purpose: the app never stores Google tokens. */
@Entity
public class Account {

    @Id
    @GeneratedCuid
    private String id;

    @Column(nullable = false, updatable = false)
    private String userId;

    @Column(nullable = false, updatable = false)
    private String type;

    @Column(nullable = false, updatable = false)
    private String provider;

    @Column(nullable = false, updatable = false)
    private String providerAccountId;

    private String scope;

    /** For JPA only. */
    protected Account() {
    }

    public Account(String userId, String type, String provider, String providerAccountId) {
        this.userId = userId;
        this.type = type;
        this.provider = provider;
        this.providerAccountId = providerAccountId;
    }

    public String getId() {
        return id;
    }

    public String getUserId() {
        return userId;
    }

    public String getType() {
        return type;
    }

    public String getProvider() {
        return provider;
    }

    public String getProviderAccountId() {
        return providerAccountId;
    }

    public String getScope() {
        return scope;
    }
}
