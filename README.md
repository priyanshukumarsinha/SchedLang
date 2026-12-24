# SchedLang

A small language for describing real-time tasks, their priorities and their deadlines. A lexer and a recursive descent parser, written in C++, read a program, build a syntax tree and check that it makes sense.

> **Status: in progress.** It reads and checks programs. Working out the order in which tasks would run is planned next.

![SchedLang](project.png)

## Example

```
task controlLoop {
    deadline = 100;
    priority = 5;
}

task sensorTask {
    priority = 3;
    deadline = 200;
}
```

## What it checks

- The program follows the grammar. The first mistake is reported with its position.
- No two tasks share a name
- Every task has a priority and a deadline
- Priorities are zero or more, and deadlines are above zero

The grammar is LL(1), so the parser never needs to look more than one token ahead. See [docs/LANGUAGE.md](docs/LANGUAGE.md) for the full grammar.

## Run it

You need `make` and a C++ compiler.

```bash
make
./build/slangparser examples/example.slang
```

## Next

- Show the run order by priority and by earliest deadline
- Warn about missed deadlines
- Automatic tests

## Licence

See [LICENSE](LICENSE).
