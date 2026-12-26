// Runs SchedLang on every program in public/programs.js,
// and keeps what it printed in public/output.js for the animations. build.sh starts this
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const site = fileURLToPath(new URL('public/', import.meta.url))
const program = fileURLToPath(new URL('schedlang', import.meta.url))
const programs = new Function(`${readFileSync(`${site}programs.js`, 'utf8')};return PROGRAMS`)()
const folder = mkdtempSync(join(tmpdir(), 'schedlang-'))
const file = join(folder, 'program.slang')

const lines = Object.entries(programs).map(([name, code]) => {
  writeFileSync(file, code)
  const { error, status, stdout, stderr } = spawnSync(program, [file], { encoding: 'utf8', timeout: 5000 })
  if (error) throw error
  return `  ${name}: \`${(status ? stderr : stdout).replace(/[\\`$]/g, '\\$&')}\`,\n`
})
rmSync(folder, { recursive: true })
writeFileSync(
  `${site}output.js`,
  `// What the C++ program printed for each of them. Made by a script, not by hand\nconst OUTPUT = {\n${lines.join('')}};\n`,
)
