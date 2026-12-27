#!/usr/bin/env python3
"""Regenerate docs/REQUIREMENTS.md from docs/requirements-data.py.

Rewrites the summary line, the per-requirement status table, the
"implemented in detail" table and the "partially started" table.
The section headings and the closing prose stay as written in the file.
"""
import importlib.util
import re
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("reqdata", ROOT / "requirements-data.py")
data = importlib.util.module_from_spec(spec)
spec.loader.exec_module(data)

NAMES, VERIFIED, PARTIAL = data.NAMES, data.VERIFIED, data.PARTIAL
TOTAL = len(NAMES)
doc = (ROOT / "REQUIREMENTS.md").read_text(encoding="utf-8")

def status(n):
    if n in VERIFIED:
        return "Verified"
    if n in PARTIAL:
        return "In Progress"
    return "Not Started"

counts = {"Verified": 0, "In Progress": 0, "Not Started": 0}
for n in NAMES:
    counts[status(n)] += 1

doc = re.sub(
    r"\*\*الإجمالي:\*\* .*",
    f"**الإجمالي:** {counts['Verified']} Verified · {counts['In Progress']} In Progress · "
    f"{counts['Not Started']} Not Started — من {TOTAL}.",
    doc,
    count=1,
)

# --- per-requirement status table ---
def fix_status_line(line):
    m = re.match(r"^\| (\d+) \| (.+) \| (Not Started|In Progress|Implemented|Tested|Verified|Blocked|Not Applicable) \|$", line)
    if not m:
        return line
    return f"| {m.group(1)} | {m.group(2)} | {status(int(m.group(1)))} |"

# --- detail table rows for verified items ---
detail_rows = {}
def fix_detail_line(line):
    m = re.match(r"^\| (\d+) \| ([^|]+) \| (.*) \|$", line)
    if not m:
        return line
    n = int(m.group(1))
    detail_rows[n] = line
    return line

lines = doc.split("\n")
mode = None
for i, line in enumerate(lines):
    if line.startswith("## البنود المنفَّذة فعلًا"):
        mode = "detail"
        continue
    if line.startswith("## بنود بدأت جزئيًا"):
        mode = "partial"
        continue
    if line.startswith("## ما لم يُنفَّذ"):
        mode = None
        continue
    if mode == "detail":
        lines[i] = fix_detail_line(line)
    else:
        lines[i] = fix_status_line(line)

# add missing detail rows (kept in numeric order, before the next section)
detail_start = next(i for i, l in enumerate(lines) if l.startswith("## البنود المنفَّذة فعلًا"))
detail_end = next(i for i, l in enumerate(lines) if l.startswith("## بنود بدأت جزئيًا"))
detail_block = lines[detail_start:detail_end]
last_row = max(i for i, l in enumerate(detail_block) if l.startswith("| ") and not l.startswith("| # |"))
existing = [int(m.group(1)) for l in detail_block for m in [re.match(r"^\| (\d+) \|", l)] if m]
missing = sorted(n for n in VERIFIED if n not in existing)
for n in missing:
    name, files, test = VERIFIED[n]
    row = f"| {n} | {name} | {files} | `{test}` |"
    # place after the last row whose id is smaller
    pos = last_row + 1
    for i in range(detail_start, detail_end):
        m = re.match(r"^\| (\d+) \|", lines[i])
        if m and int(m.group(1)) < n:
            pos = i + 1
    lines.insert(pos, row)
    detail_end += 1
    last_row = pos

# --- partially started table: sync rows with PARTIAL ---
p_start = next(i for i, l in enumerate(lines) if l.startswith("## بنود بدأت جزئيًا"))
p_end = next(i for i, l in enumerate(lines) if l.startswith("## ما لم يُنفَّذ"))
seen = {}
for i in range(p_start, p_end):
    m = re.match(r"^\| (\d+) \| ([^|]+) \| (.*) \|$", lines[i])
    if m:
        seen[int(m.group(1))] = (m.group(2).strip(), lines[i])
new_rows = []
for n in sorted(PARTIAL):
    label = NAMES.get(n, str(n)) if isinstance(NAMES, dict) else str(n)
    name = seen[n][0] if n in seen else label
    new_rows.append(f"| {n} | {name} | {PARTIAL[n]} |")
table_head = [l for l in lines[p_start:p_end] if l.startswith("| # |") or l.startswith("|---")]
lines[p_start:p_end] = [lines[p_start], "", *table_head, *new_rows, ""]

(ROOT / "REQUIREMENTS.md").write_text("\n".join(lines), encoding="utf-8")
print(f"REQUIREMENTS.md: {counts['Verified']} Verified · {counts['In Progress']} In Progress · {counts['Not Started']} Not Started")
