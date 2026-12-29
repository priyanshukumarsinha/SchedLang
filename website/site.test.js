// Run build.sh first
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { POST } from './api/schedlang.js'

const ask = async (body) => {
  const reply = await POST(new Request('http://localhost/api/schedlang', { method: 'POST', body }))
  return { status: reply.status, isAnswer: reply.headers.get('X-SchedLang') === 'yes', text: await reply.text() }
}
const load = (name, value) => new Function(`${readFileSync(`public/${name}.js`, 'utf8')};return ${value}`)()

test('the server answers every example with the saved answer', async () => {
  const programs = load('programs', 'PROGRAMS')
  const output = load('output', 'OUTPUT')
  assert.deepEqual(Object.keys(output), Object.keys(programs))
  for (const [name, code] of Object.entries(programs)) assert.equal((await ask(code)).text, output[name], name)
})

test('a mistake comes back with its line', async () => {
  const { status, isAnswer, text } = await ask('task a {\n  priority = 1\n}')
  assert.deepEqual([status, isAnswer], [200, true])
  assert.match(text, /^ERROR: Syntax error at line 3:1/)
})

test('a program that is too long is refused', async () => {
  const { status, text } = await ask('#'.repeat(20_001))
  assert.equal(status, 413)
  assert.match(text, /too long/)
})

// The page draws the text that the program prints, so a change in that text must not go unnoticed
test('the page can read every answer', () => {
  const read = load('reader', 'read')
  for (const [name, text] of Object.entries(load('output', 'OUTPUT'))) {
    const { error, line, tasks, plans } = read(text)
    if (name === 'mistake') {
      assert.ok(error && line > 0, name)
      continue
    }
    assert.ok(tasks.length > 0 && tasks.every(({ duration, deadline }) => duration > 0 && deadline > 0), name)
    for (const plan of ['priority', 'deadline']) {
      const { slots, order, late, lateCount } = plans[plan]
      assert.ok(slots.length > 0 && slots.every(({ task, end, start }) => task >= 0 && end > start), `${name}, ${plan}`)
      assert.ok(late.length > 0 || lateCount === 0, `${name}, ${plan}: late runs`)
      assert.ok(Array.isArray(order), `${name}, ${plan}`)
    }
  }
})

test('every file that the terminal starts with has an answer', () => {
  const programs = Object.values(load('programs', 'PROGRAMS'))
  for (const [name, code] of Object.entries(load('programs', 'EXAMPLES'))) {
    assert.match(name, /^\w+\.slang$/)
    assert.ok(programs.includes(code), name)
  }
})

test('the home page explains lines that are really in the answer', () => {
  const lines = load('output', 'OUTPUT').videoFirst.split('\n')
  const page = readFileSync('public/page.js', 'utf8')
  const answer = new Function(page.match(/const ANSWER = \[[\s\S]*?\n\];/)[0] + ';return ANSWER')()
  assert.ok(answer.length > 0)
  for (const [find] of answer) assert.ok(lines.some((line) => find.test(line)), String(find))
})

// The page answers these two itself, so they must stay the same as in the C++ program
test('the terminal says the same as the program, and the docs are right about exit codes', () => {
  const page = readFileSync('public/page.js', 'utf8')
  const run = (...files) => spawnSync('./schedlang', files, { encoding: 'utf8' })
  const [none, missing, late] = [run(), run('nope.slang'), run('../examples/missed.slang')]
  assert.ok(page.includes(none.stderr.trim().replace('./schedlang', 'schedlang')))
  assert.equal(missing.stderr, 'ERROR: could not open nope.slang\n')
  assert.ok(page.includes('`ERROR: could not open ${name}`'))
  assert.deepEqual([none.status, missing.status, late.status], [1, 1, 0])
  assert.match(late.stdout, /LATE/)
  assert.equal(late.stderr, '')
})
