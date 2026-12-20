-- Repeat contact by weekly cohort (Postgres; same logic as ../repeat_contact_cohorts.sql). A customer's cohort is
-- the week (Monday) of their first ticket. "Again within 7 days" means their next ticket came within 7 days of the
-- first: a sign the first answer did not solve the problem. Recent cohorts have had less time to come back, so
-- their rates are lower bounds.
WITH contacts AS (
    SELECT
        lower(customer_email) AS customer,
        created_at,
        LEAD(created_at)  OVER (PARTITION BY lower(customer_email) ORDER BY created_at) AS next_contact,
        ROW_NUMBER()      OVER (PARTITION BY lower(customer_email) ORDER BY created_at) AS nth
    FROM tickets
),
firsts AS (
    SELECT
        customer,
        to_char(date_trunc('week', created_at), 'YYYY-MM-DD')         AS cohort_week,
        EXTRACT(EPOCH FROM (next_contact - created_at)) / 86400.0     AS days_to_next
    FROM contacts
    WHERE nth = 1 AND created_at >= :start
)
SELECT
    cohort_week,
    COUNT(*)                                                                  AS customers,
    COUNT(*) FILTER (WHERE days_to_next <= 7)                                 AS again_within_7d,
    COUNT(*) FILTER (WHERE days_to_next <= 30)                                AS again_within_30d,
    ROUND(100.0 * COUNT(*) FILTER (WHERE days_to_next <= 7) / COUNT(*), 1)::float8  AS repeat_7d_pct,
    ROUND(100.0 * COUNT(*) FILTER (WHERE days_to_next <= 30) / COUNT(*), 1)::float8 AS repeat_30d_pct
FROM firsts
GROUP BY cohort_week
ORDER BY cohort_week;
