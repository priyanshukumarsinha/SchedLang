#ifndef SCHEDULER_H
#define SCHEDULER_H
#include <string>
#include <vector>
#include "../parser/ast.h"

// How to choose the next task when more than one is waiting
enum class Policy{
    HIGHEST_PRIORITY,
    EARLIEST_DEADLINE
};

// Late tasks can push the clock far, so times need more room than an int
typedef long long Time;

// One stretch of time in which a single run of a task had the processor
struct Slot{
    int task; // index in ProgramNode::tasks
    int run;  // 1 for the first run of the task, 2 for the second...
    Time start;
    Time end;
};

// One run of a task, from the moment it was ready to the moment it finished
struct Run{
    int task;
    int number;
    Time ready;
    Time deadline; // on the clock, not counted from ready
    Time finish;
};

struct Schedule{
    std::vector<Slot> slots;
    std::vector<Run> runs; // in the order they finished
    Time end;              // when the last run finished
    bool isCut;            // true if the full pattern was too long to follow to the end
};

// true if every task has a duration, which is needed to work out times
bool hasDurations(const ProgramNode &prog);

// Share of the processor needed by the repeating tasks, 1.0 = all of it
double processorUse(const ProgramNode &prog);

// Indexes of the tasks, first to run first, if all of them were waiting together
std::vector<int> runOrder(const ProgramNode &prog, Policy policy);

// Follows the clock. A task is paused as soon as a more urgent one is ready.
Schedule makeSchedule(const ProgramNode &prog, Policy policy);

#endif
