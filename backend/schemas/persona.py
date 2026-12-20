from pydantic import BaseModel, Field, field_validator
from typing import Literal, Optional
from datetime import datetime

Category = Literal["billing", "technical", "refund"]


class Persona(BaseModel):
    id: int
    category: Category
    prompt_template: str
    updated_at: datetime
    updated_by_user_id: Optional[str] = None
    version: int


PROMPT_FIELDS = ("kb_context", "few_shot_block", "customer_name", "subject", "message")


def check_prompt_template(template: str) -> str:
    """A persona prompt must contain {kb_context} and {message} and no other {placeholders}: the drafting step
    fills these five, and any other brace pair would make every draft for the category fail."""
    for needed in ("{kb_context}", "{message}"):
        if needed not in template:
            raise ValueError(f"The prompt must contain {needed}")
    try:
        template.format(**{f: "" for f in PROMPT_FIELDS})
    except (KeyError, IndexError, ValueError) as e:
        raise ValueError(f"Unknown placeholder or stray brace in the prompt: {e}. "
                         f"Allowed: {', '.join('{' + f + '}' for f in PROMPT_FIELDS)}; write literal braces as {{{{ }}}}.")
    return template


class PersonaUpdate(BaseModel):
    prompt_template: str = Field(min_length=50, max_length=10000)

    @field_validator("prompt_template")
    @classmethod
    def valid_template(cls, v: str) -> str:
        return check_prompt_template(v)
