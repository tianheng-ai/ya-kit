import type { Made, Prompt } from '../types'

const CHUNK = 4 * 1024 * 1024

export const utf8Length = (text: string): number => {
  let bytes = 0
  for (const ch of text) {
    const code = ch.codePointAt(0)!
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
  }
  return bytes
}

type Read = (offset: number, length: number) => Promise<string>

export const readLines = async (size: number, read: Read): Promise<string[]> => {
  const lines: string[] = []
  let offset = 0
  while (offset < size) {
    const text = await read(offset, CHUNK)
    if (!text) break
    const isLast = offset + CHUNK >= size
    const end = isLast ? text.length : text.lastIndexOf('\n') + 1
    if (end <= 0) break
    const whole = text.slice(0, end)
    lines.push(...whole.split('\n').filter(Boolean))
    offset += isLast ? size : utf8Length(whole)
  }
  return lines
}

// Reads the whole lines from byte `start` up to `size`, leaving a line still being written for next time: `end` is where the next read starts.
export const readNewLines = async (start: number, size: number, read: Read): Promise<{ lines: string[]; end: number }> => {
  const lines: string[] = []
  let offset = start
  let skipping = false
  while (offset < size) {
    const text = await read(offset, Math.min(CHUNK, size - offset))
    if (!text) break
    const end = text.lastIndexOf('\n') + 1
    if (end <= 0) {
      if (offset + CHUNK >= size) break
      // A line longer than a chunk: step over it rather than stop for good.
      skipping = true
      offset += utf8Length(text)
      continue
    }
    const whole = text.slice(0, end)
    lines.push(...(skipping ? whole.slice(whole.indexOf('\n') + 1) : whole).split('\n').filter(Boolean))
    skipping = false
    offset += utf8Length(whole)
  }
  return { lines, end: offset }
}

const SKIP = /^\s*(<|Caveat:)/

const blocks = (content: unknown): Record<string, unknown>[] => (Array.isArray(content) ? (content as Record<string, unknown>[]) : [])

const textOf = (content: unknown): string => {
  if (typeof content === 'string') return content
  const list = blocks(content)
  if (list.some(b => b?.type === 'tool_result')) return ''
  return list.filter(b => b?.type === 'text').map(b => String(b.text ?? '')).join('\n')
}

const toolLine = (b: Record<string, unknown>): string => {
  const input = (b.input ?? {}) as Record<string, unknown>
  const what = input.description ?? input.command ?? input.file_path ?? input.pattern ?? input.query ?? input.prompt ?? ''
  return `[${String(b.name ?? 'tool')}] ${String(what).replace(/\s+/g, ' ').slice(0, 160)}`
}

const workOf = (content: unknown): string[] =>
  blocks(content).flatMap(b => (b?.type === 'text' ? [String(b.text ?? '')] : b?.type === 'tool_use' ? [toolLine(b)] : []))

const WORK_LIMIT = 3000

export const squeeze = (text: string): string =>
  text.length <= WORK_LIMIT ? text : `${text.slice(0, WORK_LIMIT / 2)}\n…\n${text.slice(-WORK_LIMIT / 2)}`

export const promptsOf = (lines: string[]): Prompt[] => {
  const found: Prompt[] = []
  const work: string[][] = []
  for (const line of lines) {
    let row: Record<string, unknown>
    try { row = JSON.parse(line) as Record<string, unknown> } catch { continue }
    if (row.isSidechain) continue
    const content = (row.message as { content?: unknown } | undefined)?.content
    if (row.type === 'assistant' && work.length) { work[work.length - 1]!.push(...workOf(content)); continue }
    if (row.type !== 'user' || row.isMeta || row.isCompactSummary) continue
    const text = textOf(content).trim()
    if (!text || SKIP.test(text)) continue
    found.push({ uuid: String(row.uuid ?? ''), text, at: String(row.timestamp ?? ''), work: '' })
    work.push([])
  }
  return found.map((p, i) => ({ ...p, work: squeeze(work[i]!.join('\n').trim()) }))
}

const two = (n: number) => String(n).padStart(2, '0')
const WEEK = '日一二三四五六'

export const clockOf = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '--:--' : `${two(d.getHours())}:${two(d.getMinutes())}`
}

export const dayOf = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '日期不明' : `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())}（${WEEK[d.getDay()]}）`
}

export const byDay = (list: Prompt[]) => groupByDay(list)

export const WORK_PROMPT = '用繁體中文寫 1 到 3 句話，說明 Claude 回應這個提問時實際做了什麼、結果如何。只輸出摘要本身。\n\n'

export const workPrompt = (p: Prompt): string => `${WORK_PROMPT}提問：\n${p.text.slice(0, 1500)}\n\nClaude 的過程（[工具] 是它用的工具）：\n${p.work || '（沒有紀錄）'}`

export const SUMMARY_PROMPT = '用繁體中文寫一句不超過 25 個字的摘要，說明下面這個提問要 Claude 做什麼。只輸出摘要本身，不加引號或前綴。\n\n提問：\n'

export const cleanSummary = (text: string): string => text.trim().split('\n')[0]!.replace(/^["「『]|["」』]$/g, '').slice(0, 60)

const resultText = (content: unknown): string =>
  typeof content === 'string' ? content : blocks(content).map(b => String(b?.text ?? '')).join('\n')

const ARTIFACT_URL = /(?:Published|Created|Updated the Artifact at)[^\n]*?(https:\/\/claude\.ai\/(?:code\/)?artifact\/[\w-]+)/

const baseName = (path: unknown): string => String(path ?? '').split('/').filter(Boolean).pop() ?? ''

// What scanning a transcript so far has seen: the Artifact calls still waiting for their result, and the artifacts found.
export type ArtifactScan = { calls: Record<string, Record<string, unknown>>; found: Made[] }

export const emptyScan = (): ArtifactScan => ({ calls: {}, found: [] })

// Only a publish puts a page up; list, read and the others name artifacts without making one, and an asset upload is a file inside one.
const isPublish = (input: Record<string, unknown>): boolean => (input.action === undefined || input.action === 'publish') && input.asset !== true

export const scanArtifacts = (scan: ArtifactScan, lines: string[]): ArtifactScan => {
  const calls = { ...scan.calls }
  const found = new Map(scan.found.map(m => [m.url, m]))
  for (const line of lines) {
    if (!line.includes('rtifact')) continue
    let row: Record<string, unknown>
    try { row = JSON.parse(line) as Record<string, unknown> } catch { continue }
    for (const b of blocks((row.message as { content?: unknown } | undefined)?.content)) {
      if (b?.type === 'tool_use' && b.name === 'Artifact') calls[String(b.id)] = (b.input ?? {}) as Record<string, unknown>
      const input = b?.type === 'tool_result' ? calls[String(b.tool_use_id)] : undefined
      if (!input) continue
      delete calls[String(b.tool_use_id)]
      if (!isPublish(input)) continue
      const url = ARTIFACT_URL.exec(resultText(b.content))?.[1]
      if (!url) continue
      const about = String(input.description ?? input.title ?? '') || baseName(input.file_path)
      const had = found.get(url)
      if (!had) found.set(url, { url, at: String(row.timestamp ?? ''), about })
      else if (!had.about && about) found.set(url, { ...had, about })
    }
  }
  return { calls, found: [...found.values()] }
}

export const artifactsOf = (lines: string[]): Made[] => scanArtifacts(emptyScan(), lines).found

// One list from every session's artifacts: an artifact several sessions touched shows once, at the last time one of them published it.
export const mergeArtifacts = (lists: Made[][]): Made[] => {
  const all = new Map<string, Made>()
  for (const m of lists.flat()) {
    const had = all.get(m.url)
    if (!had) all.set(m.url, m)
    else all.set(m.url, { url: m.url, at: m.at > had.at ? m.at : had.at, about: had.about || m.about })
  }
  return [...all.values()].sort((a, b) => a.at.localeCompare(b.at))
}

export const groupByDay = <T extends { at: string }>(list: T[]): { day: string; items: T[] }[] => {
  const groups: { day: string; items: T[] }[] = []
  for (const item of [...list].reverse()) {
    const day = dayOf(item.at)
    const last = groups[groups.length - 1]
    if (last?.day === day) last.items.push(item)
    else groups.push({ day, items: [item] })
  }
  return groups
}

export const ARTIFACT_PROMPT = '用繁體中文寫一句不超過 25 個字的話，說明這個網頁 artifact 是做什麼的。只輸出那句話。\n\n'

export const RECAP_PROMPT = '用繁體中文、markdown 摘要到目前為止的整個 session：開頭一句話說這個 session 在做什麼；接著用 ## 小標分成「做完的事」「改過的檔案與設定」「沒做完或待確認」，每項條列，必要時用表格。只輸出摘要本身，不要開場白，也不要呼叫任何工具。'

const MD_REDIRECT = /(?:^|[^>])>{1,2}\s*(['"]?)([^\s'";|&]+\.md)\1/g

const beforeHeredoc = (command: string): string => {
  const lines = command.split('\n')
  const at = lines.findIndex(line => line.includes('<<'))
  return (at < 0 ? lines : lines.slice(0, at + 1)).join('\n')
}

export const bashMarkdowns = (command: string): string[] =>
  [...beforeHeredoc(command).matchAll(MD_REDIRECT)].map(m => m[2]!).filter(path => !/[$`*]/.test(path))

export const absolute = (path: string, cwd: string, home: string): string =>
  path.startsWith('~/') ? `${home}${path.slice(1)}` : path.startsWith('/') ? path : `${cwd.replace(/\/$/, '')}/${path.replace(/^\.\//, '')}`

// A scan read in parts: calls whose result has not been seen yet wait in `calls`, so a call and its result may sit in different parts.
export type FileScan<C, F> = { calls: Record<string, C>; found: F[] }

export const emptyFileScan = <C, F>(): FileScan<C, F> => ({ calls: {}, found: [] })

// Most rows name no file of the kind and answer no waiting call: those are skipped without parsing.
const worthParsing = (line: string, kind: RegExp, waiting: string[]): boolean =>
  kind.test(line) || (waiting.length > 0 && line.includes('tool_use_id') && waiting.some(id => line.includes(id)))

type MdCall = { paths: string[]; about: string }

export type MarkdownScan = FileScan<MdCall, Made>

export const scanMarkdowns = (scan: MarkdownScan, lines: string[], home: string): MarkdownScan => {
  const calls = { ...scan.calls }
  const found = new Map(scan.found.map(m => [m.url, m]))
  for (const line of lines) {
    if (!worthParsing(line, /\.md\b/i, Object.keys(calls))) continue
    let row: Record<string, unknown>
    try { row = JSON.parse(line) as Record<string, unknown> } catch { continue }
    const cwd = String(row.cwd ?? '')
    for (const b of blocks((row.message as { content?: unknown } | undefined)?.content)) {
      if (b?.type === 'tool_use') {
        const input = (b.input ?? {}) as Record<string, unknown>
        const file = String(input.file_path ?? '')
        const paths = (b.name === 'Write' || b.name === 'Edit' || b.name === 'MultiEdit') && /\.md$/i.test(file) ? [file]
          : b.name === 'Bash' ? bashMarkdowns(String(input.command ?? '')) : []
        if (paths.length) calls[String(b.id)] = { paths: paths.map(x => absolute(x, cwd, home)), about: String(input.content ?? input.new_string ?? input.command ?? '').slice(0, 1500) }
      }
      if (b?.type !== 'tool_result' || !calls[String(b.tool_use_id)]) continue
      const call = calls[String(b.tool_use_id)]!
      delete calls[String(b.tool_use_id)]
      if (b.is_error) continue
      for (const path of call.paths) if (!found.has(path)) found.set(path, { url: path, at: String(row.timestamp ?? ''), about: call.about })
    }
  }
  return { calls, found: [...found.values()] }
}

export const markdownsOf = (lines: string[], home: string): Made[] => scanMarkdowns(emptyFileScan(), lines, home).found

// A PDF is usually made by a shell command (a converter's output flag, a script that saves one), so every .pdf path a
// command names is a candidate, with `since` the time its call started; madePdfs keeps the ones changed after that.
const PDF_PATH = /(?:^|[\s'"=(,:])((?:~\/|\.{1,2}\/|\/)?[^\s'"=(),;|&<>:]*[^\s'"=(),;|&<>:/]\.pdf)(?=$|[\s'")\],;|&<>])/gi

const QUOTED_PDF = /(['"])([^'"\n]*?\.pdf)\1/gi

// `P=/some/dir; tool --out "$P/x.pdf"`: a variable set in the same command is filled in, so its paths are seen.
const ASSIGN = /(?:^|[\s;&|])([A-Za-z_]\w*)=(?:"([^"$`\n]*)"|'([^'\n]*)'|([^\s;&|'"$`]+))/g

export const expandVariables = (command: string): string => {
  const vars = new Map<string, string>()
  for (const m of command.matchAll(ASSIGN)) vars.set(m[1]!, m[2] ?? m[3] ?? m[4] ?? '')
  return vars.size ? command.replace(/\$\{(\w+)\}|\$(\w+)/g, (all, a: string | undefined, b: string | undefined) => vars.get((a ?? b)!) ?? all) : command
}

export const bashPdfs = (raw: string): string[] => {
  const command = expandVariables(raw)
  const quoted = [...command.matchAll(QUOTED_PDF)].map(m => m[2]!)
  const bare = [...command.replace(QUOTED_PDF, ' ').matchAll(PDF_PATH)].map(m => m[1]!)
  return [...new Set([...quoted, ...bare].map(path => path.trim()).filter(path => path && !/[$`*{}]/.test(path)))]
}

export type PdfCandidate = Made & { since: string }

type PdfCall = { paths: string[]; about: string; since: string }

export type PdfScan = FileScan<PdfCall, PdfCandidate>

export const scanPdfs = (scan: PdfScan, lines: string[], home: string): PdfScan => {
  const calls = { ...scan.calls }
  const found = [...scan.found]
  for (const line of lines) {
    if (!worthParsing(line, /\.pdf\b/i, Object.keys(calls))) continue
    let row: Record<string, unknown>
    try { row = JSON.parse(line) as Record<string, unknown> } catch { continue }
    const cwd = String(row.cwd ?? '')
    for (const b of blocks((row.message as { content?: unknown } | undefined)?.content)) {
      if (b?.type === 'tool_use') {
        const input = (b.input ?? {}) as Record<string, unknown>
        const file = String(input.file_path ?? '')
        const paths = b.name === 'Write' && /\.pdf$/i.test(file) ? [file] : b.name === 'Bash' ? bashPdfs(String(input.command ?? '')) : []
        if (paths.length) calls[String(b.id)] = { paths: paths.map(x => absolute(x, cwd, home)), about: String(input.description ?? '') + '\n' + String(input.command ?? '').slice(0, 1500), since: String(row.timestamp ?? '') }
      }
      if (b?.type !== 'tool_result' || !calls[String(b.tool_use_id)]) continue
      const call = calls[String(b.tool_use_id)]!
      delete calls[String(b.tool_use_id)]
      if (b.is_error) continue
      for (const path of call.paths) found.push({ url: path, at: String(row.timestamp ?? '') || call.since, about: call.about.trim(), since: call.since })
    }
  }
  return { calls, found }
}

export const pdfsOf = (lines: string[], home: string): PdfCandidate[] => scanPdfs(emptyFileScan(), lines, home).found

// Of every call that named a PDF, the one that made it is the last to start before the file was last changed; a file
// no call changed (one only read or opened) is left out.
export const madePdfs = (candidates: PdfCandidate[], changed: Record<string, number | undefined>): Made[] => {
  const made = new Map<string, Made>()
  for (const c of [...candidates].sort((a, b) => a.since.localeCompare(b.since))) {
    const at = changed[c.url]
    if (at === undefined || Date.parse(c.since) > at + 2000) continue
    made.set(c.url, { url: c.url, at: c.at, about: c.about })
  }
  return [...made.values()]
}

export const PDF_PROMPT = '用繁體中文寫一句不超過 25 個字的話，說明這個指令產生的 PDF 是什麼文件。只輸出那句話。\n\n'

export const docWritesOf = (lines: string[], home: string): { path: string; at: string }[] => {
  const calls = new Map<string, string[]>()
  const out: { path: string; at: string }[] = []
  for (const line of lines) {
    let row: Record<string, unknown>
    try { row = JSON.parse(line) as Record<string, unknown> } catch { continue }
    if (row.isSidechain) continue
    const cwd = String(row.cwd ?? '')
    for (const b of blocks((row.message as { content?: unknown } | undefined)?.content)) {
      if (b?.type === 'tool_use') {
        const input = (b.input ?? {}) as Record<string, unknown>
        const file = String(input.file_path ?? '')
        const paths = (b.name === 'Write' || b.name === 'Edit' || b.name === 'MultiEdit') && /\.md$/i.test(file) ? [file] : b.name === 'Bash' ? bashMarkdowns(String(input.command ?? '')) : []
        if (paths.length) calls.set(String(b.id), paths.map(x => absolute(x, cwd, home)))
      }
      if (b?.type !== 'tool_result' || b.is_error || !calls.has(String(b.tool_use_id))) continue
      for (const path of calls.get(String(b.tool_use_id))!) out.push({ path, at: String(row.timestamp ?? '') })
    }
  }
  return out
}

export const docsOfTurn = (lines: string[], home: string, roots: string[]): string[] => {
  const since = promptsOf(lines).at(-1)?.at ?? ''
  const under = (path: string) => roots.some(root => root && path.startsWith(`${root.replace(/\/+$/, '')}/`))
  return [...new Set(docWritesOf(lines, home).filter(w => w.at >= since && under(w.path)).map(w => w.path))]
}

export const fileName = (path: string): string => path.split('/').filter(Boolean).pop() ?? path

export const MARKDOWN_PROMPT = '用繁體中文寫一句不超過 25 個字的話，說明這份 markdown 文件是做什麼的。只輸出那句話。\n\n'

const DIGEST_LIMIT = 120000

export const digestOf = (list: Prompt[]): string => {
  const parts = list.map(p => `### ${dayOf(p.at)} ${clockOf(p.at)}\n提問：${p.text.slice(0, 600)}\nClaude 做的事：\n${p.work.slice(0, 1200) || '（沒有紀錄）'}`)
  let text = parts.join('\n\n')
  while (text.length > DIGEST_LIMIT && parts.length > 1) {
    parts.splice(Math.floor(parts.length / 2), 1)
    text = parts.join('\n\n')
  }
  return text
}

export const digestPrompt = (list: Prompt[]): string => `${RECAP_PROMPT}\n\n以下是這個 session 依時間排列的提問和 Claude 的過程（[工具] 是它用的工具）：\n\n${digestOf(list)}`
