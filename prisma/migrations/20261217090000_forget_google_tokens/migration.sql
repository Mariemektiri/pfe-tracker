-- L'application n'utilise pas les jetons Google. Les nouveaux ne sont plus
-- enregistrés (src/auth.ts) : ceux déjà en base sont effacés.
UPDATE "Account" SET
  "access_token" = NULL,
  "refresh_token" = NULL,
  "id_token" = NULL,
  "session_state" = NULL;
