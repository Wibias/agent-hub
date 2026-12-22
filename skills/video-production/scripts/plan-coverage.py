"""Pick one measured camera per beat on a fixed dialogue axis."""
from math import isfinite
from ortools.sat.python import cp_model


def number(value):
    if type(value) not in (int, float) or not isfinite(value):
        raise ValueError("Invalid measurement")
    return value


def coverage(beats, axis, owner):
    (ax, az), (bx, bz) = axis
    dx, dz = number(bx)-number(ax), number(bz)-number(az)
    if not beats or not (dx or dz) or not owner:
        raise ValueError("Missing action or dialogue axis")
    model = cp_model.CpModel()
    rows, rewards = [], []
    side = model.new_bool_var("side")
    direction = model.new_bool_var("direction")
    for beat in beats:
        if beat["before"] != owner or not beat["after"]:
            raise ValueError("Discontinuous prop owner")
        owner = beat["after"]
        row = []
        for camera in beat["views"]:
            x, z = camera["xz"]
            cross = dx*(number(z)-az)-dz*(number(x)-ax)
            separation = number(camera["screen_dx"])
            if (not cross or not separation or camera["visible"] is not True
                    or camera["clear"] is not True or not camera["size"]):
                continue
            pick = model.new_bool_var("pick")
            model.add(side == int(cross > 0)).only_enforce_if(pick)
            model.add(direction == int(separation > 0)).only_enforce_if(pick)
            if rows:
                for last, prev in rows[-1]:
                    if prev["size"] == camera["size"]:
                        model.add(last + pick <= 1)
            row.append((pick, camera))
            rewards.append(pick * number(camera["score"]))
        if not row:
            raise ValueError("No unobstructed view")
        model.add_exactly_one(pick for pick, _ in row)
        rows.append(row)
    model.maximize(sum(rewards))
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5
    solver.parameters.num_search_workers = 1
    status = solver.solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise ValueError(solver.status_name(status))
    return [next(view for pick, view in row if solver.value(pick)) for row in rows]
