-- Proves that a change of server or of version lost nothing. Reads only, shows no personal data.
-- Run it before and after (in the SQL Editor of Neon, for example) and compare: every line must be identical.
-- The demo accounts and the rate-limit counters are left out: they are deleted automatically.
WITH real_user AS (
    SELECT * FROM "User" WHERE "demoExpiresAt" IS NULL
), real_application AS (
    SELECT a.* FROM "Application" a JOIN real_user u ON u.id = a."userId"
), line AS (
    -- One fingerprint per row: changing a single character changes it.
    SELECT 'User' AS item, md5(t::text) AS hash FROM real_user t
    UNION ALL
    SELECT 'Account', md5(t::text) FROM "Account" t WHERE t."userId" IN (SELECT id FROM real_user)
    UNION ALL
    SELECT 'Application', md5(t::text) FROM real_application t
    UNION ALL
    SELECT 'CvVersion', md5(t::text) FROM "CvVersion" t WHERE t."userId" IN (SELECT id FROM real_user)
    UNION ALL
    SELECT 'StatusChange', md5(t::text) FROM "StatusChange" t
    WHERE t."applicationId" IN (SELECT id FROM real_application)
    UNION ALL
    SELECT 'Interview', md5(t::text) FROM "Interview" t
    WHERE t."applicationId" IN (SELECT id FROM real_application)
    UNION ALL
    SELECT 'SentCv (with the PDF)', md5(t::text) FROM "SentCv" t
    WHERE t."applicationId" IN (SELECT id FROM real_application)
    UNION ALL
    SELECT 'CvAnalysis', md5(t::text) FROM "CvAnalysis" t
    WHERE t."applicationId" IN (SELECT id FROM real_application)
), item (position, name) AS (
    VALUES (1, 'User'), (2, 'Account'), (3, 'Application'), (4, 'StatusChange'), (5, 'Interview'),
           (6, 'CvVersion'), (7, 'SentCv (with the PDF)'), (8, 'CvAnalysis')
), result AS (
    SELECT position, name, count(hash) AS number,
           coalesce(md5(string_agg(hash, '' ORDER BY hash)), '-') AS fingerprint
    FROM item LEFT JOIN line ON line.item = item.name
    GROUP BY position, name
    UNION ALL
    -- These three must always be 0.
    SELECT 9, 'PROBLEM: damaged PDF', count(*), '-' FROM "SentCv" WHERE size <> octet_length(pdf)
    UNION ALL
    SELECT 10, 'PROBLEM: e-mail not in lower case', count(*), '-' FROM "User" WHERE email <> lower(email)
    UNION ALL
    SELECT 11, 'PROBLEM: unknown password format', count(*), '-' FROM "User"
    WHERE "passwordHash" !~ '^\$2[aby]\$\d\d\$.{53}$'
)
SELECT name, number, fingerprint FROM result ORDER BY position;
