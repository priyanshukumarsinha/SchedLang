#include "parser.h"
#include "ast.h"
#include <stdexcept>
#include <iostream>
#include <set>
#include <string>

Parser::Parser(Lexer &lexer){
    this->lexer = &lexer;
    cur = lexer.peek(0);
}

void Parser::advance(){
    if(lexer->peek(0).type == cur.type && lexer->peek(0).lexeme == cur.lexeme){
        lexer->nextToken();

    }
    cur = lexer->peek(0);
}

// what the parser is looking at, for error messages
std::string Parser::got(){
    return cur.type == TokenType::EOF_TOKEN ? "the end of the file" : "'" + cur.lexeme + "'";
}

bool Parser::isProperty(TokenType t){
    return t == TokenType::KW_PRIORITY || t == TokenType::KW_DEADLINE || t == TokenType::KW_DURATION
        || t == TokenType::KW_PERIOD || t == TokenType::KW_START;
}

// except checks if the current token is the expected token
void Parser::expect(TokenType t, const std::string &msg){
    if(cur.type != t){
        throw std::runtime_error("Syntax error at line " + std::to_string(cur.line) + ":" + std::to_string(cur.col) + ", " + msg + ", got " + got());
    }
}

void Parser::parseTaskDecl(ProgramNode &prog){
    // currently cur == KW_TASK
    expect(TokenType::KW_TASK, "expected 'task'");
    advance();

    // next there should be a task name i.e identifier
    expect(TokenType::IDENT, "expected 'taskname <identifier>'");
    // if identifier found lets create a TaskNode then
    
    TaskNode t;
    t.name = cur.lexeme;
    t.line = cur.line;
    t.col = cur.col;
    
    advance();
    // now we need to give t.props
    // for that we need to scan further
    // next we expect a LBRACE {
    expect(TokenType::LBRACE, "expected '{'");
    advance();
    // if { present then we advance forward
    // and check TaskBody

    parseTaskBody(t);

    // if the nextToken gives KW_DEADLINE || KW_PRIORITY
    // these are consumed inside parseTaskBody()
    // but if } RBRACE it needs to be consumed here

    expect(TokenType::RBRACE, "expected '}'");
    advance();

    // add this task to ProgramNode
    prog.tasks.push_back(std::move(t));
    // move transfers all contents of t to tasks
    // doesn't copy but directly gives ownership 

}

void Parser::parseTaskBody(TaskNode &task){
    // the task body consists of various properties
    // so we need to parse properties here
    while(true){
        if(isProperty(cur.type)){
            parseProperty(task);
            continue;
        }
        else if(cur.type == TokenType::RBRACE){
            // break out
            // parseTaskDecl will consume RBRACE
            break;
        }
        else{
            // unexpected token
            throw std::runtime_error("Unexpected token in task body at line " 
            + std::to_string(cur.line) + ":" + std::to_string(cur.col)
            + ", got " + got() + ". Expected a property such as 'priority', or '}'.");
        }
    }

    // only parse if its priority or deadline
}

void Parser::parseProperty(TaskNode &task){
    Property p;

    // the keyword is also the name of the property
    p.key = cur.lexeme;
    p.line = cur.line;
    p.col = cur.col;

    advance();
    // next we expect assignment operator 
    expect(TokenType::EQ, "expected '=' after property name");
    advance();

    // next we expect an INT Token
    expect(TokenType::INT, "expected integer literal for property value");
    p.value = cur.intVal;
    advance();

    // next we expect a semicolon
    expect(TokenType::SEMI, "expected ';' after property");
    advance();

    // now current is either at nextProperty or }
    // which will be handled by praseTaskDecl or parseTaskBody

    // our current property must not be already present 
    // in the task we parsing right now
    for(auto &existing : task.props){
        // check with new Property key before 
        // pushing back to task.props
        if(existing.key == p.key){
            throw std::runtime_error("Duplicate property '" + p.key + "' in task '" + task.name + "' at line " + std::to_string(p.line));
        }
    }

    // push unique task
    task.props.push_back(p);
    
}

void Parser::runSemanticChecks(ProgramNode &prog){
    // now lets check as per our rules
    // Every task should have both these properties
    // i.e priority and deadline
    // both of them should have a value >=0
    // no duplicate task name

    std::set<std::string> names;
    // set of name of all tasks seen till now
    for(auto &t:prog.tasks){
        if(names.count(t.name)){
            // if name already seen
            // that means its duplicate name
            // throw error 
            throw std::runtime_error("Duplicate task name: '" + t.name + "' at line " + std::to_string(t.line));
        }
        // if not seen till now, put it in names now
        names.insert(t.name);
        // check if it has priority
        bool hasPr = false, hasDl = false;
        for(auto &p:t.props){
            if(p.key == "priority") hasPr = true;
            else if(p.key == "deadline") hasDl = true;

            // for values
            if (p.key == "priority" && (p.value < 0)) {
                throw std::runtime_error("Invalid priority value for task '" + t.name + "' at line " + std::to_string(p.line) + ": must be >= 0");
            }
            else if (p.key == "deadline" && (p.value <= 0)) {
                throw std::runtime_error("Invalid deadline value for task '" + t.name + "' at line " + std::to_string(p.line) + ": must be > 0");
            }
            else if ((p.key == "duration" || p.key == "period") && p.value <= 0) {
                throw std::runtime_error("Invalid " + p.key + " value for task '" + t.name + "' at line " + std::to_string(p.line) + ": must be > 0");
            }

            if(p.key == "priority") t.priority = p.value;
            else if(p.key == "deadline") t.deadline = p.value;
            else if(p.key == "duration") t.duration = p.value;
            else if(p.key == "period") t.period = p.value;
            else if(p.key == "start") t.start = p.value;
        }
        
        if (!hasPr) throw std::runtime_error("Task '" + t.name + "' missing 'priority' property at line " + std::to_string(t.line));
        if (!hasDl) throw std::runtime_error("Task '" + t.name + "' missing 'deadline' property at line " + std::to_string(t.line));

        // a run must be due before the next one is ready, or two runs of one task would overlap
        if(t.period > 0 && t.deadline > t.period){
            throw std::runtime_error("Task '" + t.name + "' at line " + std::to_string(t.line) + " has a deadline (" + std::to_string(t.deadline) + ") longer than its period (" + std::to_string(t.period) + ")");
        }
    }
}

ProgramNode Parser::parseProgram(){
    ProgramNode prog;
    // task <identifier> {
    //     priority = <integer>;
    //     deadline = <integer>;
    // }

    // 1. find task keyword KW_TASK

    while(cur.type == TokenType::KW_TASK){
        // 2. Simplify TaskDecl
        // std::cout << "got task keyword" << std::endl;
        parseTaskDecl(prog);
    }

    // if task keyword not present at start
    // then it must be EOF else error
    if(cur.type != TokenType::EOF_TOKEN){
        throw std::runtime_error("Syntax error at line " + std::to_string(cur.line) + ":" + std::to_string(cur.col) + ", expected 'task', got " + got());
    }

    // now lets check as per our rules
    // Every task should have both these properties
    // i.e priority and deadline
    // both of them should have a value >=0
    // no duplicate task name

    // for that we define runSemanticChecks();
    runSemanticChecks(prog);
    return prog;
}
