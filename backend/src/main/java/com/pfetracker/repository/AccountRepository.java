package com.pfetracker.repository;

import com.pfetracker.entity.Account;
import java.util.List;
import java.util.Optional;
import org.springframework.data.repository.Repository;

public interface AccountRepository extends Repository<Account, String> {

    Account save(Account account);

    Optional<Account> findByProviderAndProviderAccountId(String provider, String providerAccountId);

    List<Account> findByUserId(String userId);
}
