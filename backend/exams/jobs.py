from core.jobs import job

from . import services


@job("advance_exam_status")
def advance_exam_status():
    return services.advance_statuses()


@job("sweep_attempts")
def sweep_attempts():
    return services.sweep_overdue()


@job("grade_attempts")
def grade_attempts():
    total = 0
    while True:  # keep going until the backlog is empty (500 per batch)
        n = services.grade_pending()
        total += n
        if n < 500:
            return total
