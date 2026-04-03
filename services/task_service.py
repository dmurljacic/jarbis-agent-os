from models.task import Task, DelegateEstimate
from services.task_engine import classify_task, estimate_delegate_cost


def build_task(
    task_id: str,
    title: str,
    description: str = "",
    project: str = "",
    date: str = "this week",
    date_type: str = "scheduled",
    urgency: int = 5,
    importance: int = 5,
    estimated_effort_hours: float | None = None,
    can_delegate: bool = True,
) -> Task:
    eisenhower, recommended_action = classify_task(urgency, importance, can_delegate)

    delegate_estimate = None
    if eisenhower == "Delegate":
        estimate = estimate_delegate_cost(title)
        delegate_estimate = DelegateEstimate(
            low=estimate.get("low"),
            expected=estimate.get("expected"),
            high=estimate.get("high"),
            basis=estimate.get("basis"),
        )

    return Task(
        id=task_id,
        title=title,
        description=description,
        project=project,
        date=date,
        date_type=date_type,
        urgency=urgency,
        importance=importance,
        eisenhower=eisenhower,
        recommended_action=recommended_action,
        estimated_effort_hours=estimated_effort_hours,
        delegate_estimate=delegate_estimate,
        status="planned",
    )