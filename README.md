# SchedLang

A small language for describing real-time tasks. Write down each task's priority, deadline and duration, and SchedLang shows when each one runs and whether any deadline is missed.

It is written in C++ from scratch: a lexer, a recursive descent parser, a syntax tree and a scheduler.

![SchedLang](project.png)

## Example

`examples/missed.slang` has two repeating tasks that need 97% of the processor:

```
task sensor {
    priority = 2;
    duration = 2;
    deadline = 5;
    period = 5;
}

task motor {
    priority = 1;
    duration = 4;
    deadline = 7;
    period = 7;
}
```

SchedLang tries two methods. The first one is late, and the second is not:

```
Highest priority first
  ...
  sensor |##...##...##...##...##...##...##..|
  motor  |..###..###..###..###..###..###..##|
          0 to 34, each mark is 1
  LATE: motor #1 was due at 7 and finished at 8
  1 of 12 run(s) are late.

Earliest deadline first
  ...
  sensor |##....##....##.##...##....##..##..|
  motor  |..####..####..#..###..####..##..##|
          0 to 34, each mark is 1
  Every deadline is met.
```

## Run it

You need `make` and a C++17 compiler. The tests also need Python 3.

```bash
make
./build/schedlang examples/missed.slang
make test
```

Or with Docker, without a compiler. The first run shows the example above, and the second runs your own file:

```bash
docker build -t schedlang .
docker run --rm schedlang
docker run --rm -v "$PWD:/work:ro" schedlang my-tasks.slang
```

## Run it on a server

`server/` holds a small web server that runs this same C++ program. Send it a program, and it sends back what SchedLang printed. SchedLang's website runs it in the same way.

To put it on Google Cloud Run, open [Cloud Shell](https://shell.cloud.google.com), choose a project with billing, and run:

```bash
git clone https://github.com/priyanshukumarsinha/SchedLang.git
sh SchedLang/server/deploy.sh
```

A program can have 20,000 bytes and run for 3 seconds. Nothing is saved.

## The website

`website/` is SchedLang's own site: a terminal, animations and documentation. The terminal sends a file to `website/api/schedlang.js`, which runs the C++ program and sends back what it printed.

Vercel builds the site from this repository after every merge, and compiles SchedLang from the same code. So the site never runs an old version. To build and test it yourself, with Linux, g++, make and Node:

```bash
cd website
npm run build
npm test
```

## How it works

| Step | Folder | What it does |
| --- | --- | --- |
| 1 | `lexer/` | Splits the text into tokens and remembers the line and column of each |
| 2 | `parser/` | Checks the grammar, builds the syntax tree and checks the rules, such as no two tasks with the same name |
| 3 | `scheduler/` | Follows the clock and decides who runs next |

The grammar is LL(1), so the parser never needs to look more than one token ahead. [docs/LANGUAGE.md](docs/LANGUAGE.md) has the full grammar, the rules and the scheduling methods.

## Tests

`make test` checks each kind of error, examples worked out by hand, and 400 random programs against a second scheduler written in Python in a different way. The build and tests also run on Linux, macOS and Windows after every push.

## Limits

- It plans for one processor.
- Switching between tasks is counted as free.
- Tasks do not wait for each other or share anything.
- It is for learning and planning on paper. It does not control real tasks.

## Licence

See [LICENSE](LICENSE).
