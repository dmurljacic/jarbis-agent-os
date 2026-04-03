from pydantic import BaseModel
from typing import Optional


class DelegateEstimate(BaseModel):
    low: Optional[float] = None
    expected: Optional[float] = None
    high: Optional[float] = None
    basis: Optional[str] = None


class Task(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    project: Optional[str] = None

    # Date
    date: str
    date_type: str  # "due" or "scheduled"

    # Scoring
    urgency: int  # 1-10
    importance: int  # 1-10

    # Eisenhower
    eisenhower: str  # Do, Decide, Delegate, Delete
    recommended_action: str  # do_now, schedule, outsource, skip

    # Effort
    estimated_effort_hours: Optional[float] = None

    # Delegate
    delegate_estimate: Optional[DelegateEstimate] = None

    # Status
    status: str = "planned"