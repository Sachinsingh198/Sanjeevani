"""Paired numeric measurements for local engineering evaluation only.

Input columns are method, device_group, first, repeat, reference.
No names, IDs, images, timestamps or free-form notes are accepted.
"""
import csv
from collections import defaultdict
import json
import math
import re
import statistics
import sys


def evaluate(source):
    rows = csv.DictReader(source)
    if rows.fieldnames != ["method", "device_group", "first", "repeat", "reference"]:
        raise ValueError("Expected only method,device_group,first,repeat,reference")
    groups = defaultdict(list)
    for i, row in enumerate(rows, 2):
        if None in row or not all(re.fullmatch(r"[A-Za-z0-9_-]{1,30}", row[k] or "")
                                  for k in ("method", "device_group")):
            raise ValueError(f"Invalid group at row {i}")
        first, repeat, ref = (float(row[k]) for k in ("first", "repeat", "reference"))
        if not all(map(math.isfinite, (first, repeat, ref))):
            raise ValueError(f"Invalid number at row {i}")
        groups[row["method"], row["device_group"]].append((abs(first-repeat), first-ref))
    result = []
    for (method, device), values in sorted(groups.items()):
        difference, error = zip(*values)
        result.append(dict(method=method, device_group=device, pairs=len(values),
                           median_repeat_difference=statistics.median(difference),
                           mean_bias=statistics.mean(error),
                           mean_absolute_error=statistics.mean(map(abs, error))))
    return result


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8-sig", newline="") as source:
        print(json.dumps(evaluate(source), indent=2, allow_nan=False))
