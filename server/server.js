// A small web server for SchedLang: a program comes in as text, and what SchedLang printed goes back
const { execFile } = require('node:child_process')
const { mkdtemp, rm, writeFile } = require('node:fs/promises')
const http = require('node:http')
const { tmpdir } = require('node:os')
const path = require('node:path')

const PORT = process.env.PORT || 8080 // Cloud Run chooses the port
const PROGRAM = process.env.SCHEDLANG || '/schedlang'
const MAX_BYTES = 20_000
const MAX_TIME = 3_000 // milliseconds

// The page shows a text only if it has this header, so an error page is never mistaken for an answer
function answer(response, text, status = 200) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-SchedLang': 'yes' })
  response.end(text)
}

// Returns null as soon as the program is too long, without reading the rest
async function readProgram(request) {
  const parts = []
  let size = 0
  for await (const part of request) {
    size += part.length
    if (size > MAX_BYTES) return null
    parts.push(part)
  }
  return Buffer.concat(parts)
}

async function runProgram(code) {
  const folder = await mkdtemp(path.join(tmpdir(), 'program-'))
  try {
    const file = path.join(folder, 'program.slang')
    await writeFile(file, code)
    return await new Promise((done) =>
      execFile(PROGRAM, [file], { timeout: MAX_TIME, killSignal: 'SIGKILL', env: {} }, (error, stdout, stderr) => {
        if (!error) done({ text: stdout })
        else if (error.killed) done({ text: 'ERROR: This program took too long.', status: 422 })
        // A mistake in the program: SchedLang explains it and ends with 1
        else if (error.code === 1 && stderr) done({ text: stderr })
        else { console.error(error); done({}) }
      }))
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

http.createServer(async (request, response) => {
  try {
    if (request.method !== 'POST') {
      response.writeHead(request.method === 'GET' ? 200 : 405, { 'Content-Type': 'text/plain; charset=utf-8' })
      return response.end('SchedLang is running. Send a program with POST.\n')
    }
    const code = await readProgram(request)
    if (!code) return answer(response, `ERROR: This program is too long. The limit is ${MAX_BYTES} bytes.`, 413)
    const { text, status } = await runProgram(code)
    if (text !== undefined) return answer(response, text, status)
    response.writeHead(500).end('The server could not run SchedLang.')
  } catch (error) {
    console.error(error)
    if (!response.headersSent) response.writeHead(500)
    response.end()
  }
}).listen(PORT, () => console.log(`SchedLang is waiting on port ${PORT}`))

process.on('SIGTERM', () => process.exit(0)) // Cloud Run asks the server to stop this way
