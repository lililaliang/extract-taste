// Register an accepted case in a static website library shared by file:// and HTTP.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'

const usage = 'node library.mjs where [--root DIR] | use DIR | add ID NAME DOMAIN ENTRY [--root DIR]'
const settings = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'extract-taste-library.json')
const [action, ...args] = process.argv.slice(2)
const markers = ['/* extract-taste:sites */', '/* extract-taste:end */']

function libraryRoot(explicit) {
  let candidate = explicit || process.env.EXTRACT_TASTE_LIBRARY
  if (!candidate) {
    for (let dir = process.cwd();; dir = dirname(dir)) {
      if (existsSync(join(dir, 'site-library.js'))) { candidate = dir; break }
      if (dir === dirname(dir)) break
    }
  }
  if (!candidate && existsSync(settings)) candidate = JSON.parse(readFileSync(settings, 'utf8')).root
  if (!candidate) throw new Error('No website library configured. Use --root DIR or library.mjs use DIR.')
  const root = realpathSync(candidate)
  if (!statSync(join(root, 'site-library.js')).isFile()) throw new Error('Expected site-library.js under ' + root)
  return root
}

function writeAtomically(file, contents, mode) {
  const temp = join(dirname(file), '.' + basename(file) + '-' + randomUUID())
  try {
    writeFileSync(temp, contents, { flag: 'wx', mode })
    renameSync(temp, file)
  } finally { rmSync(temp, { force: true }) }
}

function addCase(root, [id, name, domain, entry]) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !name.trim() || name.trim() !== name)
    throw new Error('Use a stable kebab-case ID and a nonempty display name.')
  if (!/^[\p{L}\d.-]+$/u.test(domain) || new URL('https://' + domain).pathname !== '/')
    throw new Error('Supply the original hostname, without a protocol, port or path.')
  if (!entry.endsWith('.html') || entry.split('/').some(part => !part || part === '.' || part === '..') || /[\\?#%:]/.test(entry))
    throw new Error('ENTRY must be a relative HTML path without a query or fragment.')
  const page = realpathSync(join(root, entry))
  const rel = relative(root, page)
  if (!rel || rel.startsWith('..' + sep) || isAbsolute(rel) || !statSync(page).isFile())
    throw new Error('The workbench must be a file served by this library root.')

  const registry = join(root, 'site-library.js')
  const lock = registry + '.lock'
  const lockFd = openSync(lock, 'wx')
  try {
    const original = readFileSync(registry, 'utf8')
    const [begin, end] = markers.map(marker => original.indexOf(marker))
    if (begin < 0 || end <= begin || markers.some((marker,i) => original.lastIndexOf(marker) !== [begin,end][i]))
      throw new Error('Unrecognized registry format. Integrate the case using the existing library schema.')
    const start = begin + markers[0].length
    const list = JSON.parse(original.slice(start, end))
    if (!Array.isArray(list) || new Set(list.map(site=>site.id)).size !== list.length ||
        new Set(list.map(site=>site.entry)).size !== list.length) throw new Error('Registry IDs and entries must be unique.')
    const site = { id, name, domain, entry }
    const known = list.find(record => record.id === id || record.entry === entry)
    if (known) {
      if (Object.entries(site).every(([key,value]) => known[key] === value)) return 'Already registered: ' + id
      throw new Error('ID or entry already belongs to a different record. Review it before editing.')
    }
    const arrayText = original.slice(start, end)
    const closing = arrayText.lastIndexOf(']')
    const existing = arrayText.slice(0, closing).trimEnd()
    const record = JSON.stringify(site).replaceAll('/*', '/\\u002a')
    const literal = existing + (list.length ? ',' : '') + '\n  ' + record + '\n' + arrayText.slice(closing)
    const updated = original.slice(0, start) + literal + original.slice(end)
    if (readFileSync(registry, 'utf8') !== original) throw new Error('Registry changed during registration. Read it again.')
    writeAtomically(registry, updated, statSync(registry).mode & 0o777)
    return 'Registered: ' + id + ' → ' + entry
  } finally { closeSync(lockFd); rmSync(lock) }
}

try {
  let explicit
  if (args.length >= 2 && args.at(-2) === '--root') { explicit = args.pop(); args.pop() }
  if (action === 'where' && !args.length) console.log(libraryRoot(explicit))
  else if (action === 'use' && args.length === 1 && !explicit) {
    const root = libraryRoot(args[0])
    mkdirSync(dirname(settings), { recursive: true })
    // Preserve other settings if the schema grows.
    const previous = existsSync(settings) ? JSON.parse(readFileSync(settings, 'utf8')) : {}
    writeAtomically(settings, JSON.stringify({ ...previous, root }, null, 2) + '\n', 0o600)
    console.log('Personal website library: ' + root)
  } else if (action === 'add' && args.length === 4) console.log(addCase(libraryRoot(explicit), args))
  else throw new Error(usage)
} catch (error) { console.error(error.message); process.exitCode = 1 }
