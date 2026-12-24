# SchedLang language and parser

Real-time embedded systems require deterministic task scheduling to ensure timely and predictable task execution. To facilitate this, we introduce **SchedLang**, a domain-specific language (DSL) designed to define task schedules, priorities, and deadlines in a structured way.

This project implements both a **lexical analyzer (lexer)** and a **recursive descent parser** for SchedLang. The lexer converts raw input into tokens, while the parser verifies syntax and constructs an Abstract Syntax Tree (AST). Semantic checks ensure tasks are valid and non-conflicting.

---

## **Language Overview**

### **Purpose**

SchedLang describes configurations of periodic or aperiodic tasks in real-time systems. Each task specifies:

* **Task name** (identifier)
* **Priority level**
* **Deadline**
* **Duration** (optional): how long one run takes. Every task needs one before a timeline can be shown.
* **Period** (optional): how often the task repeats. Without it, the task runs once.
* **Start** (optional): when the task is first ready. It is 0 if missing.

All times use the same unit, which you choose, for example milliseconds. A higher priority number runs first. A deadline is counted from the moment the task is ready.

---

### **Program Structure**

A SchedLang program consists of one or more **task declarations**, each defining the task name and its properties within braces `{}`.

**Syntax:**

```
task <identifier> {
    priority = <integer>;
    deadline = <integer>;
    duration = <integer>;   # optional
    period = <integer>;     # optional
    start = <integer>;      # optional
}
```

---

## **Lexical Specification (Lexer)**

### **Tokens**

The lexer breaks source code into these categories:

| Token Type    | Example       | Description              |
| ------------- | ------------- | ------------------------ |
| `KW_TASK`     | `task`        | Task declaration keyword |
| `KW_PRIORITY` | `priority`    | Task priority keyword    |
| `KW_DEADLINE` | `deadline`    | Task deadline keyword    |
| `KW_DURATION` | `duration`    | Task duration keyword    |
| `KW_PERIOD`   | `period`      | Task period keyword      |
| `KW_START`    | `start`       | Task start keyword       |
| `IDENT`       | `controlLoop` | Task name (user-defined) |
| `INT`         | `5`, `100`    | Integer literals         |
| `EQ`          | `=`           | Assignment operator      |
| `SEMI`        | `;`           | Statement terminator     |
| `LBRACE`      | `{`           | Start of task block      |
| `RBRACE`      | `}`           | End of task block        |
| `EOF_TOKEN`   | —             | End-of-file marker       |

---

### **Lexical Rules**

1. **Keywords** (`task`, `priority`, `deadline`, `duration`, `period`, `start`) are matched exactly, and cannot be used as task names.
2. **Identifiers** start with a letter and may contain letters, digits or `_`.
3. **Integers** are sequences of digits (`[0-9]+`), up to 1000000.
   A `#` starts a comment, which lasts to the end of the line.
4. **Whitespace** is ignored.
5. **Symbols** (`=`, `;`, `{`, `}`) are treated as individual tokens.

---

### **Example Token Stream**

Input:

```schedlang
task controlLoop {
    priority = 5;
    deadline = 100;
}
```

Lexer Output:

```
KW_TASK (task)
IDENT (controlLoop)
LBRACE ({)
KW_PRIORITY (priority)
EQ (=)
INT (5)
SEMI (;)
KW_DEADLINE (deadline)
EQ (=)
INT (100)
SEMI (;)
RBRACE (})
EOF_TOKEN
```

---

## **Grammar Specification (Parser)**

SchedLang’s grammar defines valid program structure:

```
Program        ::= { TaskDecl }
TaskDecl       ::= "task" IDENT "{" TaskBody "}"
TaskBody       ::= { Property }
Property       ::= PropertyName "=" INT ";"
PropertyName   ::= "priority" | "deadline" | "duration" | "period" | "start"
```

**Characteristics:**

* Grammar is **LL(1)**, suitable for recursive descent parsing.
* Parsing is **deterministic** and operates in linear time.
* Syntax errors are detected and reported clearly.

---

## **Parser Implementation**

Each grammar non-terminal maps to a dedicated C++ function:

* `parseProgram()` → parses the full program
* `parseTaskDecl()` → parses a single task
* `parseTaskBody()` → parses task properties
* `parseProperty()` → parses one property
* `runSemanticChecks()` → validates task names, required properties, and value ranges

**Error Handling:**

* If an unexpected token occurs, the parser throws a descriptive syntax error:

```
ERROR: Syntax error at line 3:5, expected ';' after property, got 'deadline'
```

* Semantic errors are also reported with line numbers:

```
ERROR: Duplicate task name: 'controlLoop' at line 6
ERROR: Task 'sensorTask' missing 'deadline' property at line 1
ERROR: Task 'motor' at line 1 has a deadline (10) longer than its period (5)
```

---


## **Scheduling**

The program follows the clock and works out who has the processor, in two ways:

| Method | Next to run |
| --- | --- |
| Highest priority first | The ready task with the highest priority number |
| Earliest deadline first | The ready task whose deadline comes soonest |

A running task is paused as soon as a more urgent one is ready. Ties go to the earlier deadline, then the higher priority, then the task written first in the file. A late task keeps running until it finishes.

Repeating tasks fall into a pattern that starts again after the least common multiple of their periods, so it is enough to follow one pattern. If tasks start at different times, two more patterns are followed to let things settle. Patterns longer than 100,000 are cut, and the output says so.

`scheduler/scheduler.cpp` jumps from one event to the next instead of counting every tick. The tests compare it with a second scheduler that does count every tick.
