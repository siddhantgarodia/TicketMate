-- Ticket funnel for tickets created in the selected window (SQLite).
-- created -> AI wrote a usable draft (not the low-confidence fallback) -> a person reviewed it -> sent unchanged.
-- Automation rate = sent unchanged / created: the share of all tickets answered with the AI's words as they were.
WITH t AS (
    SELECT
        resolution_action,
        draft_json IS NOT NULL                                   AS has_draft,
        COALESCE(json_extract(draft_json, '$.confidence'), 0) > 0 AS ai_draft
    FROM tickets
    WHERE created_at >= :start
)
SELECT
    COUNT(*)                                                          AS created,
    COALESCE(SUM(ai_draft), 0)                                        AS ai_drafted,
    COALESCE(SUM(has_draft AND NOT ai_draft), 0)                      AS fallback,
    COALESCE(SUM(NOT has_draft), 0)                                   AS no_draft_yet,
    COALESCE(SUM(ai_draft AND resolution_action IS NOT NULL), 0)      AS reviewed,
    COALESCE(SUM(ai_draft AND resolution_action IS NULL), 0)          AS awaiting_review,
    COALESCE(SUM(ai_draft AND resolution_action = 'approved'), 0)     AS sent_unchanged,
    COALESCE(SUM(ai_draft AND resolution_action = 'edited'), 0)       AS sent_edited,
    COALESCE(SUM(ai_draft AND resolution_action = 'rejected'), 0)     AS rejected
FROM t;
