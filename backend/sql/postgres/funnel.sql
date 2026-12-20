-- Ticket funnel for tickets created in the selected window (Postgres; same logic as ../funnel.sql).
-- created -> AI wrote a usable draft (not the low-confidence fallback) -> a person reviewed it -> sent unchanged.
-- Automation rate = sent unchanged / created: the share of all tickets answered with the AI's words as they were.
WITH t AS (
    SELECT
        resolution_action,
        draft_json IS NOT NULL                                                AS has_draft,
        COALESCE((draft_json::json ->> 'confidence')::float8, 0) > 0         AS ai_draft
    FROM tickets
    WHERE created_at >= :start
)
SELECT
    COUNT(*)                                                                  AS created,
    COUNT(*) FILTER (WHERE ai_draft)                                          AS ai_drafted,
    COUNT(*) FILTER (WHERE has_draft AND NOT ai_draft)                        AS fallback,
    COUNT(*) FILTER (WHERE NOT has_draft)                                     AS no_draft_yet,
    COUNT(*) FILTER (WHERE ai_draft AND resolution_action IS NOT NULL)        AS reviewed,
    COUNT(*) FILTER (WHERE ai_draft AND resolution_action IS NULL)            AS awaiting_review,
    COUNT(*) FILTER (WHERE ai_draft AND resolution_action = 'approved')       AS sent_unchanged,
    COUNT(*) FILTER (WHERE ai_draft AND resolution_action = 'edited')         AS sent_edited,
    COUNT(*) FILTER (WHERE ai_draft AND resolution_action = 'rejected')       AS rejected
FROM t;
