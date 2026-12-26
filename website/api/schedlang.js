// Runs the C++ program SchedLang on a server: a program comes in as text, and what SchedLang printed goes back
import { execFile } from 'node:child_process'
import { chmod, copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const MAX_LETTERS = 20_000
const MAX_TIME = 3_000 // milliseconds

// The deployed files are read-only and may lose the permission to run, so a copy goes to the temporary folder once
let program
const getProgram = () =>
  (program ??= (async () => {
    const copy = path.join(await mkdtemp(path.join(tmpdir(), 'schedlang-')), 'schedlang')
    await copyFile(new URL('../schedlang', import.meta.url), copy)
    await chmod(copy, 0o755)
    return copy
  })())

// The page shows a text only if it has this header, so an error page is never mistaken for an answer
const answer = (text, status = 200) =>
  new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-SchedLang': 'yes' },
  })

export async function POST(request) {
  const code = await request.text()
  if (code.length > MAX_LETTERS) return answer(`ERROR: This program is too long. The limit is ${MAX_LETTERS} letters.`, 413)

  const folder = await mkdtemp(path.join(tmpdir(), 'program-'))
  try {
    const file = path.join(folder, 'program.slang')
    await writeFile(file, code)
    const { stdout } = await run(await getProgram(), [file], { timeout: MAX_TIME, killSignal: 'SIGKILL', env: {} })
    return answer(stdout)
  } catch (error) {
    if (error.killed) return answer('ERROR: This program took too long.', 422)
    // A mistake in the program: SchedLang explains it and ends with 1
    if (error.code === 1 && error.stderr) return answer(error.stderr)
    console.error(error)
    return new Response('The server could not run SchedLang.', { status: 500 })
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}
