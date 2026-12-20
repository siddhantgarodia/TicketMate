from pydantic import BaseModel
from typing import Literal, Optional


class KPIBundle(BaseModel):
    total_tickets: int
    avg_tat_hours: float
    sla_breach_count: int
    sla_breach_rate: float
    draft_approval_rate: float
    avg_classification_confidence: float
    avg_edit_distance: float


class TimeSeriesPoint(BaseModel):
    timestamp: str
    count: int


class CategoryBreakdown(BaseModel):
    category: str
    count: int
    sla_breach_count: int


class AgentStats(BaseModel):
    user_id: str
    user_email: str
    user_full_name: str
    role: str
    tickets_handled: int
    approval_rate: float
    avg_edit_distance: float


class Funnel(BaseModel):
    created: int
    ai_drafted: int
    fallback: int
    no_draft_yet: int
    reviewed: int
    awaiting_review: int
    sent_unchanged: int
    sent_edited: int
    rejected: int
    automation_rate: float  # sent unchanged / created, %


class SLACategory(BaseModel):
    category: str
    resolved: int
    target_hours: float
    avg_tat_hours: float
    median_tat_hours: float
    breaches: int
    breach_rate_pct: float


class RepeatContactCohort(BaseModel):
    cohort_week: str
    customers: int
    again_within_7d: int
    again_within_30d: int
    repeat_7d_pct: float
    repeat_30d_pct: float


class RefundStats(BaseModel):
    proposed: int
    approved: int
    declined: int
    pending: int
    needed_manager: int
    approved_amount: float
    avg_hours_to_decide: Optional[float] = None


class AnalyticsResponse(BaseModel):
    window: Literal["today", "week", "month", "all"]
    kpis: KPIBundle
    time_series: list[TimeSeriesPoint]
    category_breakdown: list[CategoryBreakdown]
    agent_leaderboard: list[AgentStats]
    funnel: Funnel
    sla_by_category: list[SLACategory]
    repeat_contact: list[RepeatContactCohort]
    refunds: RefundStats
