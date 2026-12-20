from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

from schemas.persona import Category, check_prompt_template


class ExperimentCreate(BaseModel):
    category: Category
    name: str = Field(min_length=3, max_length=120)
    hypothesis: Optional[str] = Field(default=None, max_length=1000)
    variant_b_prompt: str = Field(min_length=50, max_length=10000)
    min_detectable_lift: float = Field(default=0.10, ge=0.03, le=0.5)

    @field_validator("variant_b_prompt")
    @classmethod
    def valid_template(cls, v: str) -> str:
        return check_prompt_template(v)


class ExperimentStop(BaseModel):
    promote_b: bool = False


class VariantStats(BaseModel):
    variant: Literal["A", "B"]
    drafted: int
    reviewed: int
    sent_unchanged: int
    rejected: int
    sent_unchanged_rate: Optional[float] = None
    rejection_rate: Optional[float] = None
    mean_edit_distance: Optional[float] = None


class TestResult(BaseModel):
    diff: float
    z: float
    p_value: float
    ci_low: float
    ci_high: float


class Experiment(BaseModel):
    id: int
    category: Category
    name: str
    hypothesis: Optional[str] = None
    variant_b_prompt: str
    min_detectable_lift: float
    baseline_rate: float
    planned_n_per_variant: int
    status: Literal["running", "stopped"]
    outcome: Optional[str] = None
    started_at: datetime
    stopped_at: Optional[datetime] = None
    a: VariantStats
    b: VariantStats
    ready: bool
    verdict: str
    test: Optional[TestResult] = None
