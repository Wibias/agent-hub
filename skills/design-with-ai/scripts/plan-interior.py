"""Plan axis-aligned furniture envelopes on an integer centimetre grid."""
from ortools.sat.python import cp_model
from shapely.geometry import box


def pair(values, low=0):
    a, b = values
    if any(type(n) is not int or not low <= n <= 100000 for n in (a, b)):
        raise ValueError("Invalid centimetres")
    return a, b


def check(spec, positions):
    width, depth = pair(spec["room"], 1)
    room = box(0, 0, width, depth)
    if set(positions) != set(spec["items"]):
        raise ValueError("Missing or unexpected furniture")
    reserved = []
    for x, z, w, d in spec["clear"]:
        pair((x, z))
        pair((w, d), 1)
        area = box(x, z, x+w, z+d)
        if not room.covers(area):
            raise ValueError("Clear area outside room")
        reserved.append(area)
    for name, pos in positions.items():
        x, z = pair(pos)
        w, d = pair(spec["items"][name]["size"], 1)
        area = box(x, z, x+w, z+d)
        if not room.covers(area) or any(area.intersection(other).area > 0 for other in reserved):
            raise ValueError(f"Invalid placement of {name}")
        reserved.append(area)


def plan(spec):
    width, depth = pair(spec["room"], 1)
    model = cp_model.CpModel()
    xs, zs, costs, points = [], [], [], {}
    for name, item in spec["items"].items():
        w, d = pair(item["size"], 1)
        if w > width or d > depth:
            raise ValueError("Oversized item")
        x = model.new_int_var(0, width-w, name+"X")
        z = model.new_int_var(0, depth-d, name+"Z")
        points[name] = x, z
        xs.append(model.new_fixed_size_interval_var(x, w, name+"W"))
        zs.append(model.new_fixed_size_interval_var(z, d, name+"D"))
        for var, target in zip((x, z), pair(item["near"])):
            delta = model.new_int_var(0, 100000, "offset")
            model.add_abs_equality(delta, var-target)
            costs.append(delta)
        for a, b, u, v in spec["clear"]:
            pair((a, b))
            pair((u, v), 1)
            sides = [model.new_bool_var("side") for _ in range(4)]
            for side, condition in zip(sides, (x+w <= a, x >= a+u, z+d <= b, z >= b+v)):
                model.add(condition).only_enforce_if(side)
            model.add_bool_or(sides)
    model.add_no_overlap_2d(xs, zs)
    model.minimize(sum(costs))
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5
    solver.parameters.num_search_workers = 1
    status = solver.solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise ValueError(solver.status_name(status))
    result = {k: [solver.value(v) for v in point] for k, point in points.items()}
    check(spec, result)
    return result
