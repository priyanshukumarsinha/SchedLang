#include <algorithm>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>
#include "lexer/lexer.h"
#include "parser/parser.h"
#include "parser/ast.h"
#include "scheduler/scheduler.h"

static const int CHART_WIDTH = 60;
static const size_t MAX_LINES = 30;

static void printTasks(const ProgramNode &prog){
    std::cout << prog.tasks.size() << " task(s)\n";
    for(auto &t : prog.tasks){
        std::cout << "  " << t.name << ": priority " << t.priority << ", deadline " << t.deadline;
        if(t.duration > 0) std::cout << ", duration " << t.duration;
        if(t.period > 0) std::cout << ", every " << t.period;
        if(t.start > 0) std::cout << ", from " << t.start;
        std::cout << "\n";
    }
}

static std::string nameOf(const ProgramNode &prog, int task, int run){
    std::string name = prog.tasks[task].name;
    return prog.tasks[task].period > 0 ? name + " #" + std::to_string(run) : name;
}

// One row for each task, with # where it had the processor
static void printChart(const ProgramNode &prog, const Schedule &plan){
    Time step = std::max<Time>(1, (plan.end + CHART_WIDTH - 1) / CHART_WIDTH);
    int columns = (int)((plan.end + step - 1) / step);
    size_t width = 0;
    for(auto &t : prog.tasks) width = std::max(width, t.name.size());

    for(int i=0; i<(int)prog.tasks.size(); i++){
        std::string row(columns, '.');
        for(auto &s : plan.slots){
            if(s.task != i) continue;
            for(Time c = s.start/step; c <= (s.end-1)/step; c++) row[c] = '#';
        }
        std::cout << "  " << prog.tasks[i].name << std::string(width - prog.tasks[i].name.size(), ' ') << " |" << row << "|\n";
    }
    std::cout << "  " << std::string(width, ' ') << "  0 to " << plan.end << ", each mark is " << step << "\n";
}

static void printPlan(const ProgramNode &prog, Policy policy){
    std::cout << (policy == Policy::HIGHEST_PRIORITY ? "\nHighest priority first\n" : "\nEarliest deadline first\n");
    if(!hasDurations(prog)){
        int place = 1;
        for(int i : runOrder(prog, policy)) std::cout << "  " << place++ << ". " << prog.tasks[i].name << "\n";
        return;
    }

    Schedule plan = makeSchedule(prog, policy);
    for(size_t i=0; i<plan.slots.size() && i<MAX_LINES; i++){
        const Slot &s = plan.slots[i];
        std::cout << "  " << s.start << "-" << s.end << "  " << nameOf(prog, s.task, s.run) << "\n";
    }
    if(plan.slots.size() > MAX_LINES) std::cout << "  ... and " << plan.slots.size() - MAX_LINES << " more\n";
    printChart(prog, plan);
    if(plan.isCut) std::cout << "  Note: the full pattern is longer than this. Only the first part was checked.\n";

    size_t late = 0;
    for(auto &r : plan.runs){
        if(r.finish <= r.deadline) continue;
        if(late++ < MAX_LINES){
            std::cout << "  LATE: " << nameOf(prog, r.task, r.number) << " was due at " << r.deadline
                      << " and finished at " << r.finish << "\n";
        }
    }
    if(late == 0) std::cout << "  Every deadline is met.\n";
    else std::cout << "  " << late << " of " << plan.runs.size() << " run(s) are late.\n";
}

int main(int argc, char *argv[]){
    if(argc != 2){
        std::cerr << "Usage: " << argv[0] << " <file.slang>\n";
        return 1;
    }

    std::ifstream file(argv[1]);
    if(!file){
        std::cerr << "ERROR: could not open " << argv[1] << "\n";
        return 1;
    }
    std::stringstream buffer;
    buffer << file.rdbuf(); // read entire file

    try{
        Lexer lex(buffer.str());
        Parser p(lex);
        ProgramNode prog = p.parseProgram();
        if(prog.tasks.empty()){
            std::cout << "There are no tasks in this file.\n";
            return 0;
        }

        printTasks(prog);
        if(processorUse(prog) > 0){
            double use = processorUse(prog);
            std::cout << "The repeating tasks need " << std::fixed << std::setprecision(1) << use*100 << "% of the processor";
            std::cout << (use > 1.0000001 ? ", which is more than there is.\n" : ".\n");
        }
        printPlan(prog, Policy::HIGHEST_PRIORITY);
        printPlan(prog, Policy::EARLIEST_DEADLINE);
        if(!hasDurations(prog)) std::cout << "\nGive every task a duration to see a timeline and check the deadlines.\n";
    }
    catch(const std::exception &e){
        std::cerr << "ERROR: " << e.what() << "\n";
        return 1;
    }
    return 0;
}
