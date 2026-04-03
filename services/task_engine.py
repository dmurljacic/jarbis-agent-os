def classify_task(urgency: int, importance: int, can_delegate: bool = True):
    if urgency >= 7 and importance >= 7:
        return "Do", "do_now"

    if importance >= 7 and urgency < 7:
        return "Decide", "schedule"

    if urgency >= 7 and importance < 7 and can_delegate:
        return "Delegate", "outsource"

    return "Delete", "skip"


def estimate_delegate_cost(task_title: str):
    title = task_title.lower()

    if "mulch" in title or "yard" in title:
        return {
            "low": 200,
            "expected": 350,
            "high": 600,
            "basis": "landscaping avg"
        }

    if "clean" in title:
        return {
            "low": 100,
            "expected": 150,
            "high": 250,
            "basis": "cleaning services"
        }

    if "paint" in title:
        return {
            "low": 300,
            "expected": 800,
            "high": 1500,
            "basis": "painting labor"
        }

    return {
        "low": 50,
        "expected": 150,
        "high": 300,
        "basis": "generic labor"
    }