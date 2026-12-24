#include "scheduler.h"
#include <algorithm>

// The longest stretch of time that is followed, so that odd periods such as
// 997 and 1009 cannot keep the program running for ever
static const Time MAX_TIME = 100000;
static const int MAX_RUNS = 20000;

struct Waiting{
    int task;
    int number;
    Time ready;
    Time deadline;
    Time left; // time still needed
};

bool hasDurations(const ProgramNode &prog){
    for(auto &t : prog.tasks) if(t.duration == 0) return false;
    return !prog.tasks.empty();
}

double processorUse(const ProgramNode &prog){
    double use = 0;
    for(auto &t : prog.tasks) if(t.period > 0) use += (double)t.duration / t.period;
    return use;
}

// true if a should run before b. Ties are broken in a fixed way,
// so the same program always gives the same answer
static bool isBefore(const ProgramNode &prog, Policy policy, int taskA, Time deadlineA, int taskB, Time deadlineB){
    int priorityA = prog.tasks[taskA].priority, priorityB = prog.tasks[taskB].priority;
    if(policy == Policy::HIGHEST_PRIORITY && priorityA != priorityB) return priorityA > priorityB;
    if(deadlineA != deadlineB) return deadlineA < deadlineB;
    if(priorityA != priorityB) return priorityA > priorityB;
    return taskA < taskB; // written first in the file
}

std::vector<int> runOrder(const ProgramNode &prog, Policy policy){
    std::vector<int> order;
    for(int i=0; i<(int)prog.tasks.size(); i++) order.push_back(i);
    std::sort(order.begin(), order.end(), [&](int a, int b){
        return isBefore(prog, policy, a, prog.tasks[a].deadline, b, prog.tasks[b].deadline);
    });
    return order;
}

static Time gcd(Time a, Time b){
    return b == 0 ? a : gcd(b, a%b);
}

// New runs become ready until this time. Repeating tasks fall into a pattern that
// starts again after the least common multiple of their periods.
static Time lastReadyTime(const ProgramNode &prog, bool &isCut){
    Time pattern = 1, latestStart = 0;
    isCut = false;
    for(auto &t : prog.tasks){
        latestStart = std::max(latestStart, (Time)t.start);
        if(t.period > 0) pattern = std::min(pattern / gcd(pattern, t.period) * t.period, MAX_TIME + 1);
    }
    // When tasks start at different times, the pattern can take one more round to settle
    Time time = latestStart == 0 ? pattern : latestStart + 2*pattern;
    if(time > MAX_TIME){
        isCut = true;
        time = MAX_TIME;
    }
    return time;
}

static std::vector<Waiting> listRuns(const ProgramNode &prog, bool &isCut){
    Time until = lastReadyTime(prog, isCut);
    std::vector<Waiting> runs;
    for(int i=0; i<(int)prog.tasks.size(); i++){
        const TaskNode &t = prog.tasks[i];
        int number = 1;
        for(Time ready = t.start; number == 1 || ready < until; ready += t.period){
            runs.push_back({i, number++, ready, ready + t.deadline, t.duration});
            if(t.period == 0) break;
        }
    }
    std::stable_sort(runs.begin(), runs.end(), [](const Waiting &a, const Waiting &b){ return a.ready < b.ready; });
    if((int)runs.size() > MAX_RUNS){
        runs.resize(MAX_RUNS);
        isCut = true;
    }
    return runs;
}

Schedule makeSchedule(const ProgramNode &prog, Policy policy){
    Schedule result;
    result.end = 0;
    std::vector<Waiting> runs = listRuns(prog, result.isCut);
    std::vector<Waiting> waiting;
    size_t next = 0; // next run that is not ready yet
    Time now = 0;

    while(next < runs.size() || !waiting.empty()){
        // nothing to do: jump to the time when something is ready
        if(waiting.empty()) now = std::max(now, runs[next].ready);
        while(next < runs.size() && runs[next].ready <= now) waiting.push_back(runs[next++]);

        auto best = std::min_element(waiting.begin(), waiting.end(), [&](const Waiting &a, const Waiting &b){
            return isBefore(prog, policy, a.task, a.deadline, b.task, b.deadline);
        });

        // run it until it finishes or another run is ready, whichever is first
        Time until = now + best->left;
        if(next < runs.size()) until = std::min(until, runs[next].ready);

        std::vector<Slot> &slots = result.slots;
        bool isSame = !slots.empty() && slots.back().task == best->task && slots.back().run == best->number && slots.back().end == now;
        if(isSame) slots.back().end = until;
        else slots.push_back({best->task, best->number, now, until});

        best->left -= until - now;
        now = until;
        if(best->left == 0){
            result.runs.push_back({best->task, best->number, best->ready, best->deadline, now});
            waiting.erase(best);
        }
    }
    result.end = now;
    return result;
}
