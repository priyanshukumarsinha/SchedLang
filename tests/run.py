"""Checks SchedLang from the outside, the way a person uses it.

The random checks compare the program with a second scheduler written here in a different,
slower and simpler way: it decides again at every single tick of the clock.
"""
import math
import random
import re
import subprocess
import sys
import tempfile
from pathlib import Path

PROGRAM = sys.argv[1] if len(sys.argv) > 1 else "build/schedlang"
EXAMPLES = Path(__file__).parent.parent / "examples"
failed = 0


def run(text):
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder) / "program.slang"
        file.write_bytes(text.encode())
        return subprocess.run([PROGRAM, str(file)], capture_output=True, encoding="utf-8", timeout=20)


def check(name, is_right, detail=""):
    global failed
    print(("ok    " if is_right else "FAIL  ") + name)
    if not is_right:
        failed += 1
        print(detail)


def task(name="a", **values):
    values = {"priority": 1, "deadline": 10, **values}
    body = "".join(f" {key} = {value};" for key, value in values.items() if value is not None)
    return f"task {name} {{{body} }}\n"


def section(output, title):
    return output.split(title + "\n")[1].split("\n\n")[0]


# Mistakes are reported with their place
ERRORS = {
    "missing semicolon": ("task a {\n  priority = 1\n  deadline = 5;\n}", "line 3:3, expected ';' after property, got 'deadline'"),
    "column on the first line": ("job a { }", "line 1:1, expected 'task', got 'job'"),
    "file ends too early": ("task a { priority = 1;", "got the end of the file"),
    "unknown character": ("task a { priority = 1; deadline = 5; } @", "line 1:40, expected 'task', got '@'"),
    "a letter outside English": ("é", "got 'é'"),
    "unknown property": ("task a { speed = 1; }", "got 'speed'"),
    "no name": ("task { }", "got '{'"),
    "missing priority": (task(priority=None), "missing 'priority'"),
    "missing deadline": (task(deadline=None), "missing 'deadline'"),
    "same property twice": ("task a { priority = 1; priority = 2; deadline = 5; }", "Duplicate property 'priority'"),
    "same name twice": (task() + task(), "Duplicate task name: 'a' at line 2"),
    "deadline of zero": (task(deadline=0), "Invalid deadline"),
    "duration of zero": (task(duration=0), "Invalid duration"),
    "period of zero": (task(period=0), "Invalid period"),
    "negative number": (task(priority="-1"), "expected integer"),
    "huge number": (task(priority="99999999999999"), "Number too large at line 1"),
    "deadline longer than period": (task(deadline=10, period=5), "longer than its period"),
}
for name, (text, message) in ERRORS.items():
    result = run(text)
    check("error: " + name, result.returncode == 1 and message in result.stderr, result.stdout + result.stderr)

# Things that must keep working
check("an empty file is not an error", run("# only a comment\n").returncode == 0)
old = run((EXAMPLES / "example.slang").read_text())
check("a program without durations gives the run order", "1. controlLoop\n  2. sensorTask" in old.stdout, old.stdout)
crossed = run(task("late", priority=9, deadline=50) + task("soon", priority=1, deadline=5)).stdout
check("priority and deadline can give opposite orders",
      "1. late" in section(crossed, "Highest priority first") and "1. soon" in section(crossed, "Earliest deadline first"), crossed)

# Worked out by hand: 2 every 5 and 4 every 7
missed = run((EXAMPLES / "missed.slang").read_text()).stdout
check("by priority, motor finishes at 8 instead of 7", "motor #1 was due at 7 and finished at 8" in section(missed, "Highest priority first"), missed)
check("by deadline, nothing is late", "Every deadline is met." in section(missed, "Earliest deadline first"), missed)

too_much = run(task("a", duration=3, deadline=4, period=4) + task("b", duration=3, deadline=6, period=6)).stdout
check("too much work is pointed out", "125.0% of the processor, which is more than there is" in too_much, too_much)
long_pattern = run(task("a", duration=1, deadline=997, period=997) + task("b", duration=1, deadline=1009, period=1009)).stdout
check("a very long pattern is cut, and says so", "Only the first part was checked" in long_pattern, long_pattern)


# A second scheduler, one tick at a time
def tick_by_tick(tasks, by_priority):
    pattern = math.lcm(*[t["period"] for t in tasks if t["period"]] or [1])
    latest = max(t["start"] for t in tasks)
    until = latest + 2 * pattern if latest else pattern
    left, clock, slots, late = [], 0, [], []
    for i, t in enumerate(tasks):
        starts = range(t["start"], max(until, t["start"] + 1), t["period"]) if t["period"] else [t["start"]]
        left += [{"i": i, "n": n + 1, "ready": s, "due": s + t["deadline"], "left": t["duration"]} for n, s in enumerate(starts)]
    while left:
        ready = [r for r in left if r["ready"] <= clock]
        if ready:
            def urgency(r):
                priority = -tasks[r["i"]]["priority"]
                return (priority, r["due"], r["i"]) if by_priority else (r["due"], priority, r["i"])
            now = min(ready, key=urgency)
            if slots and slots[-1][:2] == [now["i"], now["n"]] and slots[-1][3] == clock:
                slots[-1][3] += 1
            else:
                slots.append([now["i"], now["n"], clock, clock + 1])
            now["left"] -= 1
            if now["left"] == 0:
                left.remove(now)
                if clock + 1 > now["due"]:
                    late.append((now["i"], now["n"], clock + 1))
        clock += 1
    return slots, late


random.seed(24)
wrong = overlooked = 0
ROUNDS = 400
for _ in range(ROUNDS):
    tasks = []
    for _ in range(random.randint(1, 4)):
        period = random.choice([0, 4, 5, 6, 8, 10, 12])
        tasks.append({"priority": random.randint(0, 3), "duration": random.randint(1, 5), "period": period,
                      "deadline": random.randint(1, period or 20), "start": random.choice([0, 0, random.randint(1, 9)])})
    text = "".join(task(f"t{i}", **{k: v for k, v in t.items() if v or k in ("priority", "start")}) for i, t in enumerate(tasks))
    output = run(text).stdout
    for by_priority, title in ((True, "Highest priority first"), (False, "Earliest deadline first")):
        slots, late = tick_by_tick(tasks, by_priority)
        part = section(output, title)
        name = lambda i, n: f"t{i} #{n}" if tasks[i]["period"] else f"t{i}"
        shown = re.findall(r"^  (\d+-\d+)  (.+)$", part, re.M)
        expected = [(f"{a}-{b}", name(i, n)) for i, n, a, b in slots][:30]
        shown_late = re.findall(r"LATE: (.+) was due at \d+ and finished at (\d+)", part)
        if shown != expected or shown_late != [(name(i, n), str(f)) for i, n, f in late][:30]:
            wrong += 1
        if tasks and by_priority is False and late and sum(t["duration"] / t["period"] for t in tasks if t["period"]) <= 1 \
                and all(t["period"] == t["deadline"] and t["start"] == 0 for t in tasks):
            overlooked += 1
check(f"{ROUNDS} random programs match the tick-by-tick scheduler", wrong == 0, f"{wrong} differ")
check("earliest deadline first never fails when the work fits", overlooked == 0, f"{overlooked} failed")

# Broken input must give a clear error, never a crash
pieces = ["task", "a", "{", "}", "=", ";", "priority", "deadline", "duration", "period", "start", "5", "0", "@", "é", "\n", "#", " "]
crashes = sum(run(" ".join(random.choices(pieces, k=random.randint(0, 25)))).returncode not in (0, 1) for _ in range(300))
check("300 scrambled files never crash it", crashes == 0, f"{crashes} crashed")

print("\nAll checks passed." if not failed else f"\n{failed} check(s) failed.")
sys.exit(1 if failed else 0)
