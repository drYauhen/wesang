// We Sang local MCP server: tools that need Eugene's Mac (Upscayl, sips) and the media library
// through Google Drive for desktop. Runs on the Mac, started by the Claude desktop app over stdio;
// a cloud session reaches it through the app. No dependencies: Node 24 runs this file as is.
//   node packages/local-mcp/server.ts        (setup and tools: README.md next to this file)
// Narrow on purpose: every tool does one known job inside the media library — no free shell.
// It also passes on the cloud server `we-sang` (the admin's /mcp) with an Access service token, so a session keeps the
// app's tools when the Claude apps' own login to that connector has expired (README: "The app's tools through here").
// The root: $WESANG_MEDIA, else the one ~/Library/CloudStorage/GoogleDrive-*/My Drive/WeSang_Media
// (same rule as scripts/sync-media-kit.mjs).
import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const SERVER = { name: 'wesang-local', version: '0.2.0' }
const REMOTE_URL = process.env.WESANG_MCP_URL ?? 'https://admin.wesang.workers.dev/mcp'
/** Keychain items (service names; account: the macOS user) holding the Access service token, when not in the env. */
const KEYCHAIN = { id: 'wesang-access-client-id', secret: 'wesang-access-client-secret' }
const SECURITY = '/usr/bin/security'
const REMOTE_TIMEOUT = 5 * 60_000
const UPSCAYL = process.env.UPSCAYL_APP ?? '/Applications/Upscayl.app'
const UPSCAYL_BIN = join(UPSCAYL, 'Contents/Resources/bin/upscayl-bin')
const UPSCAYL_MODELS = join(UPSCAYL, 'Contents/Resources/models')
const UPSCAYL_MODEL = 'upscayl-standard-4x'
const SIPS = '/usr/bin/sips'
const COVER_SIZE = 2048
const JPEG_QUALITY = 92
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp'])

/** An error the agent should read as is (bad input, missing app) — not a crash. */
class ToolError extends Error {}

function findRoot(): string {
  if (process.env.WESANG_MEDIA) return process.env.WESANG_MEDIA
  const cloud = join(homedir(), 'Library/CloudStorage')
  const found = existsSync(cloud)
    ? readdirSync(cloud)
        .filter((name) => name.startsWith('GoogleDrive-'))
        .map((name) => join(cloud, name, 'My Drive/WeSang_Media'))
        .filter((path) => existsSync(path))
    : []
  if (found.length !== 1) throw new ToolError(`Found ${found.length} WeSang_Media folders under ${cloud}; set WESANG_MEDIA in the server config.`)
  return found[0]
}

const ignored = (name: string) => name.startsWith('_') || name.startsWith('.')

/** The role of a library file name: `Song [Role, mark…].ext` → `Role` (docs: _WeSang/docs/song-folder.md). */
function roleOf(name: string): string | null {
  const match = / \[([^\]]*)\]\.[^.]+$/.exec(name)
  return match ? match[1].split(',')[0].trim() : null
}

async function songFolder(song: unknown): Promise<{ root: string; name: string; dir: string }> {
  if (typeof song !== 'string' || !song.trim()) throw new ToolError('`song` is required: the song folder name, e.g. "Still Alive".')
  const name = song.trim()
  if (/[/\\]/.test(name) || ignored(name)) throw new ToolError(`Not a song folder name: "${name}".`)
  const root = findRoot()
  const dir = join(root, name)
  if (!(await stat(dir).catch(() => null))?.isDirectory()) throw new ToolError(`No song folder "${name}" in ${root}.`)
  return { root, name, dir }
}

async function size(file: string): Promise<{ width: number; height: number }> {
  const { stdout } = await exec(SIPS, ['-g', 'pixelWidth', '-g', 'pixelHeight', file])
  const width = Number(/pixelWidth:\s*(\d+)/.exec(stdout)?.[1])
  const height = Number(/pixelHeight:\s*(\d+)/.exec(stdout)?.[1])
  if (!width || !height) throw new ToolError(`Could not read the size of ${file}.`)
  return { width, height }
}

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

async function upscaleCover(args: { song?: unknown; source?: unknown }): Promise<string> {
  const { name, dir } = await songFolder(args.song)
  const imageDir = join(dir, 'Image')
  const files = (await readdir(imageDir).catch(() => [] as string[])).filter((file) => !ignored(file))

  const cover = files.find((file) => roleOf(file) === 'Cover')
  if (cover) throw new ToolError(`"${name}" already has a cover: Image/${cover}. Park it first (prefix "_"), then run again.`)

  let source: string
  if (args.source !== undefined) {
    if (typeof args.source !== 'string' || /[/\\]/.test(args.source) || !files.includes(args.source)) {
      throw new ToolError(`No image "${String(args.source)}" in "${name}/Image/". There: ${files.join(', ') || 'nothing'}.`)
    }
    source = args.source
  } else {
    const candidates = files.filter((file) => IMAGE_EXTENSIONS.has(extname(file).toLowerCase()) && roleOf(file) !== 'CoverVideo')
    if (candidates.length !== 1) {
      throw new ToolError(`Pass \`source\`: ${candidates.length} candidate images in "${name}/Image/"${candidates.length ? `: ${candidates.join(', ')}` : ''}.`)
    }
    source = candidates[0]
  }

  const sourcePath = join(imageDir, source)
  const before = await size(sourcePath)
  if (before.width !== before.height) {
    throw new ToolError(`"${source}" is ${before.width} × ${before.height}; a cover must be square. Crop it first.`)
  }

  const output = join(imageDir, `${name} [Cover].jpg`)
  const tmp = await mkdtemp(join(tmpdir(), 'wesang-cover-'))
  let scaled = sourcePath
  let how = 'no upscale needed, resized'
  try {
    if (before.width < COVER_SIZE) {
      if (!existsSync(UPSCAYL_BIN)) throw new ToolError(`Upscayl not found at ${UPSCAYL}. Install it: brew install --cask upscayl`)
      scaled = join(tmp, 'cover.png')
      await exec(UPSCAYL_BIN, ['-i', sourcePath, '-o', scaled, '-s', '4', '-m', UPSCAYL_MODELS, '-n', UPSCAYL_MODEL, '-f', 'png'], { timeout: 10 * 60_000 })
      how = `Upscayl ${UPSCAYL_MODEL}`
    }
    await exec(SIPS, ['-Z', String(COVER_SIZE), '-s', 'format', 'jpeg', '-s', 'formatOptions', String(JPEG_QUALITY), scaled, '--out', output])
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }

  const after = await size(output)
  const bytes = (await stat(output)).size
  return [
    `Wrote ${name}/Image/${name} [Cover].jpg: ${after.width} × ${after.height}, ${megabytes(bytes)} (JPEG q${JPEG_QUALITY}).`,
    `From Image/${source} (${before.width} × ${before.height}), ${how}.`,
    'The source is left as it is: keep it until Eugene has compared the two, then park it with "_".',
  ].join('\n')
}

async function doctor(): Promise<string> {
  const lines = [`${SERVER.name} ${SERVER.version}, Node ${process.version}`]
  try {
    const root = findRoot()
    const songs = (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory() && !ignored(entry.name))
    lines.push(`Media library: ${root} (${songs.length} songs)`)
  } catch (error) {
    lines.push(`Media library: NOT FOUND — ${(error as Error).message}`)
  }
  lines.push(`Upscayl: ${existsSync(UPSCAYL_BIN) ? UPSCAYL : `NOT FOUND at ${UPSCAYL} — brew install --cask upscayl`}`)
  lines.push(`sips: ${existsSync(SIPS) ? SIPS : 'NOT FOUND (macOS only)'}`)
  const token = await credentials()
  lines.push(`we-sang token: ${token ? `from the ${token.from}` : `NOT FOUND — env WESANG_ACCESS_CLIENT_ID / _SECRET or Keychain ${KEYCHAIN.id} / ${KEYCHAIN.secret}`}`)
  await refreshRemoteTools()
  lines.push(`we-sang (${REMOTE_URL}): ${remoteState}`)
  return lines.join('\n')
}

type Tool = {
  name: string
  description: string
  inputSchema: object
  run: (args: Record<string, unknown>) => Promise<string>
}

const TOOLS: Tool[] = [
  {
    name: 'media_doctor',
    description: 'Checks what the local tools need on the Mac: the media library folder (Google Drive for desktop), Upscayl, sips. Run it first when a local tool fails.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: doctor,
  },
  {
    name: 'upscale_cover',
    description:
      'Makes a song\'s cover "<song>/Image/<song> [Cover].jpg": 2048 × 2048 JPEG from a square source image in the song\'s Image/ folder, upscaled with Upscayl (standard 4x) when smaller. Refuses if the song already has a [Cover]. Leaves the source as it is. Takes about a minute.',
    inputSchema: {
      type: 'object',
      properties: {
        song: { type: 'string', description: 'The song folder name in WeSang_Media, e.g. "Still Alive".' },
        source: { type: 'string', description: 'File name inside the song\'s Image/ folder. Optional when there is exactly one candidate image.' },
      },
      required: ['song'],
      additionalProperties: false,
    },
    run: upscaleCover,
  },
]

// The cloud server `we-sang`: its tools are listed and called through here. The token comes from the env
// (WESANG_ACCESS_CLIENT_ID / _SECRET, as Claude Code's .mcp.json), else from the Keychain: the desktop app starts this
// server without the shell's env. Never logged, never returned.
type Credentials = { id: string; secret: string; from: string }

async function keychain(service: string): Promise<string | null> {
  try {
    return (await exec(SECURITY, ['find-generic-password', '-s', service, '-w'])).stdout.trim() || null
  } catch {
    return null
  }
}

async function credentials(): Promise<Credentials | null> {
  const { WESANG_ACCESS_CLIENT_ID: id, WESANG_ACCESS_CLIENT_SECRET: secret } = process.env
  if (id && secret) return { id, secret, from: 'environment' }
  const [kid, ksecret] = await Promise.all([keychain(KEYCHAIN.id), keychain(KEYCHAIN.secret)])
  return kid && ksecret ? { id: kid, secret: ksecret, from: 'Keychain' } : null
}

/** One JSON-RPC call to the cloud server (stateless Streamable HTTP: JSON, or SSE with one answer). */
async function remote(method: string, params: object = {}): Promise<any> {
  const token = await credentials()
  if (!token) {
    throw new ToolError(`No Access service token for ${REMOTE_URL}: set WESANG_ACCESS_CLIENT_ID / WESANG_ACCESS_CLIENT_SECRET, or the Keychain items ${KEYCHAIN.id} / ${KEYCHAIN.secret} (README).`)
  }
  const response = await fetch(REMOTE_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'CF-Access-Client-Id': token.id,
      'CF-Access-Client-Secret': token.secret,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    redirect: 'manual',
    signal: AbortSignal.timeout(REMOTE_TIMEOUT),
  })
  if (!response.ok) throw new ToolError(`${REMOTE_URL} answered ${response.status} ${response.statusText} to ${method} (token from ${token.from}).`)
  const body = await response.text()
  const json = (response.headers.get('content-type') ?? '').includes('text/event-stream')
    ? body.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).at(-1) ?? ''
    : body
  const message = JSON.parse(json)
  if (message.error) throw new ToolError(`${REMOTE_URL}: ${message.error.message ?? JSON.stringify(message.error)}`)
  return message.result
}

type RemoteTool = { name: string; [key: string]: unknown }
let remoteTools: RemoteTool[] = []
let remoteState = 'not read yet'

/** Reads the cloud server's tool list; on failure keeps the last one (the local tools work either way). */
async function refreshRemoteTools(): Promise<void> {
  try {
    const tools = ((await remote('tools/list')).tools ?? []) as RemoteTool[]
    remoteTools = tools.filter((tool) => !TOOLS.some((local) => local.name === tool.name))
    remoteState = `${remoteTools.length} tools`
  } catch (error) {
    remoteState = `NOT REACHED — ${(error as Error).message}`
    console.error(`we-sang tools not listed: ${(error as Error).message}`)
  }
}

// MCP over stdio: newline-delimited JSON-RPC 2.0. stdout is the protocol; logs go to stderr.
type Message = { jsonrpc: '2.0'; id?: string | number | null; method?: string; params?: Record<string, any> }

const send = (message: object): void => {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
}

async function handle(message: Message): Promise<void> {
  const { id, method, params } = message
  if (id === undefined || id === null) return // a notification (e.g. notifications/initialized): no answer
  switch (method) {
    case 'initialize':
      return send({ id, result: { protocolVersion: params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: SERVER } })
    case 'ping':
      return send({ id, result: {} })
    case 'tools/list':
      await remoteReady
      return send({ id, result: { tools: [...TOOLS.map(({ run: _run, ...tool }) => tool), ...remoteTools] } })
    case 'tools/call': {
      const tool = TOOLS.find((entry) => entry.name === params?.name)
      if (!tool) {
        // Not ours: the cloud server's (even if its list was not read at start), its answer passed on as is.
        try {
          return send({ id, result: await remote('tools/call', { name: params?.name, arguments: params?.arguments ?? {} }) })
        } catch (error) {
          return send({ id, result: { content: [{ type: 'text', text: `we-sang: ${(error as Error).message}` }], isError: true } })
        }
      }
      try {
        const text = await tool.run(params?.arguments ?? {})
        return send({ id, result: { content: [{ type: 'text', text }] } })
      } catch (error) {
        const text = error instanceof ToolError ? error.message : `Failed: ${(error as Error).message}`
        if (!(error instanceof ToolError)) console.error(error)
        return send({ id, result: { content: [{ type: 'text', text }], isError: true } })
      }
    }
    default:
      return send({ id, error: { code: -32601, message: `Method not found: ${method}` } })
  }
}

// Read once at start, so the first tools/list has them (it waits for this, a few seconds at most).
const remoteReady = Promise.race([refreshRemoteTools(), new Promise((resolve) => setTimeout(resolve, 10_000))])

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  let message: Message
  try {
    message = JSON.parse(line)
  } catch {
    send({ id: null, error: { code: -32700, message: 'Parse error' } })
    return
  }
  handle(message).catch((error) => {
    console.error(error)
    send({ id: message.id ?? null, error: { code: -32603, message: (error as Error).message } })
  })
})
