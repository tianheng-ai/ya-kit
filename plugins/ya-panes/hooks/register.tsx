import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderElement, RenderSurface } from 'claude-code'

import type { Earlier, ItemBranch, Made, Prompt, PromptReviews, ReviewModel, Round, Thread, ThreadMarks, TreeState, Worktree } from '../types'
import { type EarlierTurn, MODEL_NAMES, PROMPT, PROMPT_TITLE, answeredCount, cleanRewrite, draftBackground, newReview, parseReview as parsePromptReview, pickOption, reviewPrompt as promptReviewPrompt, rewritePrompt, withNote } from './prompt'
import type { Gathered, Shelf } from './threads'
import { draftRest, ASK_PROMPT, abText, answeredOf, answersOf, archive, decisionsOf, pendingOf, askPrompt, composePrompt, groupsOf, relatedPrompt, trailText, isSkipped, mergeDraft, newRound, noteOf, parseCompose, parseQuestions, togglePick, toggleSkip, useAlt, withNotes } from './decide'
import { APPEND, LOG_DIR, changedShare, fingerprint, lineOf, monthOf } from './usage'
import { THREADS, THREADS_TITLE, applyReview, isReviewDue, openTotal, parseReview, reviewPrompt, earlierOf, branchesOf, parseBranchStates, splitByBranch, otherBranchesOf, gatherableOf, groupOf, withAlso, twinsOf, copiesOf, GATHERED, applyGather, gatherPrompt, parseGather, stampOf, adoptBranch, branchOf, doneOf, markOf, SLUG_PROMPT, slugOf, parseTreeState, isTreeLeft, treeSteps, readMark, HANDOFFS, tildeOf, withDocs, withoutDoc, movedDoc, relatedDocsPrompt, parseRelated, projectOf, dayOf, handoffHead, withStatus, doneDir, undoneDir, handoffText, isArchived, laterOf, unlater, withLater, withoutLater, stampBranch, shareOf, mergeThreads, openCount, openOf, parseSettle, parseSplit, parseThreads, resumeText, settledText, settlePrompt, settleThreads, splitPrompt, threadPrompt, treeOf, upgradeThreads, withItemIds, withTurn } from './threads'
import { appendOps, askDraft, conflictPrompt, diffOps, foldOps, isThreadLevel, opsKey, outcomeOfOp, parseConflict, redFlagOf, refOf, resolveDraft, resolverOf, seedOf, upgradeOps } from './sync'
import type { Ask, Conflict, Draft, Logs, Outcome, Shape } from './sync'
import { SQLITE, START_WEB, STAMPS_SQL, WEB_VERSION, importable, parseStamps, webDbPath, writeSql } from './web'
import type { WebSession } from './web'
import { emptyFileScan, scanMarkdowns, scanPdfs, type MarkdownScan, type PdfScan, digestPrompt, docsOfTurn, ARTIFACT_PROMPT, MARKDOWN_PROMPT, PDF_PROMPT, fileName, madePdfs, markdownsOf, pdfsOf, RECAP_PROMPT, SUMMARY_PROMPT, artifactsOf, byDay, emptyScan, mergeArtifacts, readNewLines, scanArtifacts, type ArtifactScan, cleanSummary, clockOf, groupByDay, promptsOf, readLines, workPrompt } from './history'

const PANE = 'handoff'
const TITLE = 'Handoff'
const HISTORY = 'history'
const HISTORY_TITLE = 'History'
const ARTIFACTS = 'artifacts'
const ARTIFACTS_TITLE = 'Outputs'
const DECIDE = 'decide'
const DECIDE_TITLE = 'Decide'

const prompts = atom({ plugin: 'ya-panes', key: 'prompts' } as const, [] as Prompt[], { shape: 'prompts-2' })
const summaries = atom({ plugin: 'ya-panes', key: 'summaries' } as const, {} as Record<string, string>, { shape: 'summaries-1' })
const works = atom({ plugin: 'ya-panes', key: 'works' } as const, {} as Record<string, string>, { shape: 'works-1' })
const opened = atom({ plugin: 'ya-panes', key: 'open' } as const, [] as string[], { shape: 'open-1' })
const made = atom({ plugin: 'ya-panes', key: 'artifacts' } as const, [] as Made[], { shape: 'artifacts-1' })
const projectMade = atom({ plugin: 'ya-panes', key: 'projectArtifacts' } as const, [] as Made[], { shape: 'project-artifacts-1' })
const markdowns = atom({ plugin: 'ya-panes', key: 'markdowns' } as const, [] as Made[], { shape: 'markdowns-1' })
const pdfs = atom({ plugin: 'ya-panes', key: 'pdfs' } as const, [] as Made[], { shape: 'pdfs-1' })
const projectMarkdowns = atom({ plugin: 'ya-panes', key: 'projectMarkdowns' } as const, [] as Made[], { shape: 'project-markdowns-1' })
const projectPdfs = atom({ plugin: 'ya-panes', key: 'projectPdfs' } as const, [] as Made[], { shape: 'project-pdfs-1' })
const closedSections = atom({ plugin: 'ya-panes', key: 'closedSections' } as const, [] as string[], { shape: 'closed-sections-1' })
const madeNames = atom({ plugin: 'ya-panes', key: 'artifactNames' } as const, {} as Record<string, string>, { shape: 'artifact-names-1' })
const recap = atom({ plugin: 'ya-panes', key: 'recap' } as const, '', { shape: 'recap-1' })
const round = atom({ plugin: 'ya-panes', key: 'round' } as const, null as Round | null, { shape: 'round-3' })
const decideBusy = atom({ plugin: 'ya-panes', key: 'decideBusy' } as const, '', { shape: 'decide-busy-1' })
const pastRounds = atom({ plugin: 'ya-panes', key: 'pastRounds' } as const, [] as Round[], { shape: 'past-rounds-3' })
const openPast = atom({ plugin: 'ya-panes', key: 'openPast' } as const, [] as string[], { shape: 'open-past-1' })
const lastAsk = atom({ plugin: 'ya-panes', key: 'lastAsk' } as const, null as { id: string; answer: string } | null, { shape: 'last-ask-1' })
const noteBusy = atom({ plugin: 'ya-panes', key: 'noteBusy' } as const, false, { shape: 'note-busy-1' })
const openGroups = atom({ plugin: 'ya-panes', key: 'openGroups' } as const, [] as string[], { shape: 'open-groups-1' })
const openBits = atom({ plugin: 'ya-panes', key: 'openBits' } as const, [] as string[], { shape: 'open-bits-1' })
const openDays = atom({ plugin: 'ya-panes', key: 'openDays' } as const, [] as string[], { shape: 'open-days-1' })
const pastOpen = atom({ plugin: 'ya-panes', key: 'pastOpen' } as const, false, { shape: 'past-open-1' })
const promptReviews = atom({ plugin: 'ya-panes', key: 'promptReviews' } as const, null as PromptReviews | null, { shape: 'prompt-reviews-1' })
const promptBusy = atom({ plugin: 'ya-panes', key: 'promptBusy' } as const, '', { shape: 'prompt-busy-1' })
const recapOpen = atom({ plugin: 'ya-panes', key: 'recapOpen' } as const, false, { shape: 'recap-open-1' })

const quote = (path: string): string => (/^[\w./~-]+$/.test(path) ? path : `'${path.replace(/'/g, `'\\''`)}'`)

export const commands = (cwd: string, id: string) => ({
  resume: `cd ${quote(cwd)} && claude --resume ${id}`,
  fork: `cd ${quote(cwd)} && claude --resume ${id} --fork-session`,
  id,
})

type Which = keyof ReturnType<typeof commands>

const ROWS: { which: Which; label: string; about: string }[] = [
  { which: 'resume', label: '📋 複製接續指令', about: '貼到另一個終端機執行，就能接著這個 session 往下做。先關掉這裡再貼，兩邊同時開會互相蓋掉紀錄。' },
  { which: 'fork', label: '🌿 複製分支指令', about: '貼到另一個終端機，另開一份這個 session 的副本，這裡可以繼續用，兩邊互不影響。' },
  { which: 'id', label: '🔑 複製 session ID', about: '只複製這個 session 的 ID，給其他工具或自己組指令用。' },
]

export const firstCwd = (head: string): string | undefined => {
  for (const line of head.split('\n')) {
    const found = /"cwd":("(?:[^"\\]|\\.)*")/.exec(line)
    if (found) return JSON.parse(found[1]!) as string
  }
  return undefined
}

const transcript = async ($: EngineInterface): Promise<string> => (await $.session.info()).transcriptPath

const startDir = async ($: EngineInterface): Promise<string> => {
  const path = await transcript($)
  const head = path ? await $.fs.read(path, { length: 262144 }).catch(() => '') : ''
  return firstCwd(head) ?? (await $.session.root())
}

let busy = false

const byTime = (list: Made[]): Made[] => [...list].sort((a, b) => a.at.localeCompare(b.at))

// Where a session's subagents keep their transcripts: a folder named by the session, next to its own transcript.
const subagentDir = (transcriptPath: string): string => `${transcriptPath.replace(/\.jsonl$/, '')}/subagents`

const subagentLines = async ($: EngineInterface, transcriptPath: string): Promise<string[]> => {
  const dir = subagentDir(transcriptPath)
  const lines: string[] = []
  for (const f of await $.fs.list(dir).catch(() => [])) {
    if (f.kind !== 'file' || !f.name.endsWith('.jsonl')) continue
    const file = `${dir}/${f.name}`
    lines.push(...(await readLines(f.size, (offset, length) => $.fs.read(file, { offset, length }))))
  }
  return lines
}

// How far each transcript in this project's folder has been read, and what it held: only the new end of a file is read again.
type ProjectScan = { end: number; scan: ArtifactScan; docs: MarkdownScan; papers: PdfScan }
const projectScans = new Map<string, ProjectScan>()

// Everything published or written from this project's folder, the closed sessions' as well as the open ones'.
const projectOutputs = async ($: EngineInterface, current: string, home: string): Promise<{ things: Made[]; docs: Made[]; papers: Made[] } | undefined> => {
  const dir = dirOf(current)
  if (!dir) return undefined
  const scanFile = async (path: string, size: number) => {
    const had = projectScans.get(path)
    const from: ProjectScan = had && size >= had.end ? had : { end: 0, scan: emptyScan(), docs: emptyFileScan(), papers: emptyFileScan() }
    if (size === from.end) return
    const { lines, end } = await readNewLines(from.end, size, (offset, length) => $.fs.read(path, { offset, length }))
    projectScans.set(path, { end, scan: scanArtifacts(from.scan, lines), docs: scanMarkdowns(from.docs, lines, home), papers: scanPdfs(from.papers, lines, home) })
  }
  for (const f of await $.fs.list(dir).catch(() => [])) {
    if (f.kind === 'file' && f.name.endsWith('.jsonl')) await scanFile(`${dir}/${f.name}`, f.size)
    if (f.kind !== 'dir') continue
    const helpers = subagentDir(`${dir}/${f.name}.jsonl`)
    for (const g of await $.fs.list(helpers).catch(() => [])) if (g.kind === 'file' && g.name.endsWith('.jsonl')) await scanFile(`${helpers}/${g.name}`, g.size)
  }
  const scans = [...projectScans.values()]
  const candidates = scans.flatMap(s => s.papers.found)
  return {
    things: mergeArtifacts(scans.map(s => s.scan.found)),
    docs: mergeArtifacts(scans.map(s => s.docs.found)),
    papers: byTime(madePdfs(candidates, await changedTimes($, candidates.map(c => c.url)))),
  }
}

// When each file was last changed, for the ones that still exist.
const changedTimes = async ($: EngineInterface, urls: string[]): Promise<Record<string, number | undefined>> => {
  const changed: Record<string, number | undefined> = {}
  for (const url of new Set(urls)) {
    const st = await $.fs.stat(url).catch(() => undefined)
    changed[url] = st && st.kind === 'file' ? st.mtimeMs : undefined
  }
  return changed
}

const summarize = async ($: EngineInterface, list: Prompt[]) => {
  const stored = ((await $.store.get('summaries')) ?? {}) as Record<string, string>
  await update($, summaries, now => ({ ...stored, ...now }))
  const known = await read($, summaries)
  for (const p of [...list].reverse()) {
    if (known[p.uuid]) continue
    const r = await $.model.complete({ model: 'haiku', prompt: SUMMARY_PROMPT + p.text.slice(0, 3000), maxTokens: 120, effort: 'low' })
    if (!r.isAnswered) continue
    const line = cleanSummary(r.text)
    const all = await update($, summaries, now => ({ ...now, [p.uuid]: line }))
    await $.store.set('summaries', all)
  }
}

const nameArtifacts = async ($: EngineInterface, list: Made[], ask = ARTIFACT_PROMPT) => {
  const stored = ((await $.store.get('artifactNames')) ?? {}) as Record<string, string>
  await update($, madeNames, now => ({ ...stored, ...now }))
  const known = await read($, madeNames)
  for (const a of list) {
    if (known[a.url] || !a.about) continue
    const r = await $.model.complete({ model: 'haiku', prompt: ask + a.about.slice(0, 2000), maxTokens: 120, effort: 'low' })
    if (!r.isAnswered) continue
    const all = await update($, madeNames, now => ({ ...now, [a.url]: cleanSummary(r.text) }))
    await $.store.set('artifactNames', all)
  }
}

const recapKey = async ($: EngineInterface) => `recap:${await $.session.id()}`

const writeRecap = async ($: EngineInterface) => {
  await update($, recap, () => '')
  const forked = await $.model.fork({ prompt: RECAP_PROMPT, effort: 'low' })
  const r = forked.isAnswered ? forked : await $.model.complete({ model: 'sonnet', prompt: digestPrompt(await read($, prompts)), maxTokens: 4000, effort: 'low' })
  if (!r.isAnswered) {
    await update($, recapOpen, () => false)
    $.ui.toast(`摘要失敗：${r.reason}`)
    return
  }
  const text = r.text.trim()
  await update($, recap, () => text)
  await $.store.set(await recapKey($), text)
}

const toggleRecap = async ($: EngineInterface) => {
  const isOpen = await update($, recapOpen, now => !now)
  if (!isOpen || (await read($, recap))) return
  const stored = await $.store.get(await recapKey($))
  if (typeof stored === 'string' && stored) await update($, recap, () => stored)
  else await writeRecap($)
}

export const openers = (platform: string | undefined, target: string): string[][] => {
  if (platform === 'macos') return [['open', target]]
  if (platform === 'windows') return [['rundll32', 'url.dll,FileProtocolHandler', target]]
  if (platform === 'wsl') return [['wslview', target], ['xdg-open', target]]
  if (platform === 'linux') return [['xdg-open', target]]
  return [['open', target], ['xdg-open', target]]
}

const openUrl = async ($: EngineInterface, url: string) => {
  const { platform } = await $.session.info()
  for (const argv of openers(platform, url)) {
    const ran = await $.process.run(argv).catch(() => undefined)
    if (ran?.exitCode === 0) return
  }
  $.ui.toast(`打不開：${url}`)
}

const usage = { machine: '', chain: Promise.resolve() as Promise<unknown>, filled: '', conflicted: new Set<string>() }

const machineOf = async ($: EngineInterface): Promise<string> => {
  if (usage.machine) return usage.machine
  const out = await $.process.run(['hostname', '-s'], { timeoutMs: 5000 }).catch(() => undefined)
  usage.machine = out?.stdout.trim() || (await $.session.machine()).machine
  return usage.machine
}

const logUsage = ($: EngineInterface, kind: string, turn: string, fields: Record<string, unknown> = {}) => {
  if (!settings.isUsageLog) return
  const work = async () => {
    const home = await $.env.get('HOME')
    if (!home) return
    const ts = new Date().toISOString()
    const base = { ts, session: await $.session.id(), turn, machine: await machineOf($), project: await $.session.cwd() }
    const dir = `${home}/${LOG_DIR}`
    await $.process.run([...APPEND, dir, `${dir}/${monthOf(ts)}`], { stdin: lineOf(base, kind, fields), timeoutMs: 5000 })
  }
  usage.chain = usage.chain.then(work, work).catch(() => undefined)
}

const ASK_FP = fingerprint(ASK_PROMPT)

const logArchived = ($: EngineInterface, done: Round) => {
  const answers = answersOf(done)
  answers.forEach((_, q) => {
    if (isSkipped(done, q)) logUsage($, 'decide.skip', done.id, { q, from: done.questions[q]?.from ?? '' })
    else if (noteOf(done, q) && !(done.picked[q] ?? []).length) logUsage($, 'decide.note', done.id, { q, chars: noteOf(done, q).length })
  })
  const warned = done.questions.map((x, q) => ({ x, q })).filter(({ x }) => x.from === 'warning')
  logUsage($, 'decide.archived', done.id, { answered: answers.filter(Boolean).length, total: done.questions.length, warnings: warned.length, warningsAnswered: warned.filter(({ q }) => answers[q] && !isSkipped(done, q)).length, hadConflict: usage.conflicted.has(done.id), isComposed: done.reply !== '', by: done.by, isEarly: false })
  usage.conflicted.delete(done.id)
}

const pastKey = async ($: EngineInterface) => `decide:${await $.session.id()}`

const roundKey = async ($: EngineInterface) => `decideRound:${await $.session.id()}`

const setRound = async ($: EngineInterface, change: (now: Round | null) => Round | null): Promise<Round | null> => {
  const next = await update($, round, change)
  await $.store.set(await roundKey($), next).catch(() => undefined)
  return next
}

const loadRound = async ($: EngineInterface) => {
  if (await read($, round)) return
  const stored = (await $.store.get(await roundKey($))) as Round | null | undefined
  if (stored && Array.isArray(stored.questions)) await update($, round, () => stored)
}

const loadPast = async ($: EngineInterface) => {
  await loadRound($).catch(() => undefined)
  const stored = await $.store.get(await pastKey($))
  if (Array.isArray(stored) && !(await read($, pastRounds)).length) await update($, pastRounds, () => stored as Round[])
}

const typed: { id: string; notes: Record<number, string> } = { id: '', notes: {} }

const keepTyped = (id: string, q: number, text: string) => {
  if (typed.id !== id) Object.assign(typed, { id, notes: {} })
  typed.notes[q] = text
}

const saveNotes = async ($: EngineInterface) =>
  setRound($, now => (now && typed.id === now.id ? withNotes(now, typed.notes) : now))

const archiveRound = async ($: EngineInterface) => {
  const now = await saveNotes($)
  if (!now) return
  const isNew = now.questions.length > 0 && !(await read($, pastRounds)).some(r => r.id === now.id)
  const past = await update($, pastRounds, list => archive(list, now))
  if (isNew && settings.isThreads) void settleRound($, now).catch(() => undefined)
  if (isNew) logArchived($, now)
  await setRound($, () => null)
  await $.store.set(await pastKey($), past)
}

const TAIL = 400000

const lastTurns = async ($: EngineInterface): Promise<Prompt[]> => {
  const path = await transcript($)
  if (!path) return []
  const { size } = await $.fs.stat(path)
  const start = Math.max(0, size - TAIL)
  const lines = await readLines(size - start, (offset, length) => $.fs.read(path, { offset: start + offset, length }))
  return promptsOf(start ? lines.slice(1) : lines)
}

const recentTurns = async ($: EngineInterface): Promise<string> => trailText(await lastTurns($))

const askQuestions = async ($: EngineInterface, id: string, answer: string, known?: string) => {
  await archiveRound($)
  await update($, lastAsk, () => ({ id, answer }))
  await update($, decideBusy, () => 'reading')
  const started = Date.now()
  try {
    const background = known ?? (await recentTurns($).catch(() => ''))
    const r = await $.model.complete({ model: 'haiku', prompt: askPrompt(answer, background, await threadLines($)), maxTokens: 4000, effort: 'low' })
    const questions = r.isAnswered ? parseQuestions(r.text) : undefined
    logUsage($, 'decide.asked', id, { model: 'haiku', groups: groupsOf(questions ?? []).length, questions: questions?.length ?? 0, warnings: (questions ?? []).filter(x => x.from === 'warning').length, replyChars: answer.length, fp: ASK_FP, ms: Date.now() - started, isFailed: !questions, isAgain: known !== undefined })
    if (!questions) $.ui.toast('Decide：這則回覆的題目整理失敗，可以按「重新整理題目」再試')
    await setRound($, () => ({ ...newRound(id, new Date().toISOString(), answer, questions ?? []), background }))
  } finally {
    await update($, decideBusy, () => '')
  }
}

const reaskQuestions = async ($: EngineInterface) => {
  const now = await read($, round)
  if (!now || (await read($, decideBusy))) return
  await setRound($, () => null)
  logUsage($, 'decide.reask', now.id)
  await askQuestions($, now.id, now.source, now.background)
}

const askAlt = async ($: EngineInterface) => {
  const now = await read($, round)
  if (!now || (await read($, decideBusy))) return
  await update($, decideBusy, () => 'alt')
  try {
    const r = await $.model.complete({ model: now.by === 'sonnet' ? 'haiku' : 'sonnet', prompt: askPrompt(now.source, now.background ?? '', await threadLines($)), maxTokens: 4000, effort: 'low' })
    const questions = r.isAnswered ? parseQuestions(r.text) : undefined
    logUsage($, 'decide.alt', now.id, { model: now.by === 'sonnet' ? 'haiku' : 'sonnet', questions: questions?.length ?? 0, isFailed: !questions })
    if (!questions) {
      $.ui.toast('Decide：對照用的題目整理失敗，可以再按一次')
      return
    }
    await setRound($, held => (held && held.id === now.id ? { ...held, alt: questions } : held))
  } finally {
    await update($, decideBusy, () => '')
  }
}

const unstick = async ($: EngineInterface) => {
  await loadRound($).catch(() => undefined)
  const was = await read($, decideBusy)
  await update($, decideBusy, () => '')
  await update($, threadBusy, () => false)
  await update($, noteBusy, () => false)
  const last = await read($, lastAsk)
  if (was === 'reading' && last && !(await read($, round))) await askQuestions($, last.id, last.answer)
}

const openNote = async ($: EngineInterface, q: number) => {
  const now = await read($, round)
  if (!now?.questions[q]) return
  const key = `${now.by}:${q}`
  const bit = `note:${now.id}:${now.by}:${q}`
  const list = await update($, openBits, bits => (bits.includes(bit) ? bits.filter(x => x !== bit) : [...bits, bit].slice(-200)))
  if (list.includes(bit)) logUsage($, 'decide.open', now.id, { q, what: 'note' })
  if (!list.includes(bit) || now.related?.[key] || (await read($, noteBusy))) return
  await update($, noteBusy, () => true)
  try {
    const r = await $.model.complete({ model: 'haiku', prompt: relatedPrompt(now, q), maxTokens: 2000, effort: 'low' })
    const text = r.isAnswered ? r.text.trim() : ''
    if (!text) $.ui.toast('相關摘要整理失敗，收起來再按一次試試')
    else await setRound($, held => (held && held.id === now.id && held.by === now.by ? { ...held, related: { ...held.related, [key]: text } } : held))
  } finally {
    await update($, noteBusy, () => false)
  }
}

const pick = async ($: EngineInterface, q: number, o: number) => {
  await setRound($, now => (now ? togglePick(now, q, o) : now))
}

const skip = async ($: EngineInterface, q: number) => {
  await setRound($, now => (now ? toggleSkip(now, q) : now))
}

const settings = { isAutoSend: true, isThreads: true, isUsageLog: false, reviewModel: 'sonnet' as ReviewModel }

const REFUSED: Record<string, string> = { dialog: '有東西佔著鍵盤（例如這個分頁或對話框）', no_composer: '這個 session 沒有輸入框', unanswered: '輸入框沒有回應' }

const sendReply = async ($: EngineInterface, now: Round, reply: string, surface: RenderSurface, isBoxFolded = false) => {
  const box = await $.prompt.read()
  await setRound($, held => (held && held.id === now.id ? { ...held, reply, conflicts: [] } : held))
  if (settings.isAutoSend) {
    const cleared = box.text ? await $.prompt.fill({ text: '', mode: 'replace' }) : { isFilled: true }
    const text = cleared.isFilled && !isBoxFolded ? mergeDraft(box.text, now.reply, reply) : reply
    await archiveRound($)
    void $.prompt.submit({ text, asUser: true }).catch(() => { $.ui.toast('送出失敗，彙整好的內容在 Decide 分頁的歷史選項裡') })
    return
  }
  const draft = isBoxFolded ? reply : mergeDraft(box.text, now.reply, reply)
  const filled = await $.prompt.fill({ text: draft, mode: 'replace' })
  if (filled.isFilled) {
    usage.filled = draft
    $.ui.toast('已貼到輸入框，確認後按 Enter 送出')
    return
  }
  const why = REFUSED[filled.refusal ?? ''] ?? '原因不明'
  const copied = await $.ui.copy({ text: reply, surface })
  $.ui.toast(copied.isCopied ? `沒能貼到輸入框（${why}），已複製到剪貼簿，回到輸入框按 Cmd+V 貼上` : `沒能貼到輸入框（${why}），也沒能複製；彙整好的內容在 Decide 分頁，可以按「複製」`)
}

const composeReply = async ($: EngineInterface, surface: RenderSurface) => {
  const now = await saveNotes($)
  const extra = now ? draftRest((await $.prompt.read().catch(() => ({ text: '' }))).text, now.reply).trim() : ''
  if (!now || (answeredOf(now) === 0 && !extra) || (await read($, decideBusy))) return
  await update($, decideBusy, () => 'writing')
  try {
    const r = await $.model.complete({ model: 'sonnet', prompt: composePrompt(now, await read($, pastRounds), extra), maxTokens: 3000, effort: 'medium' })
    if (!r.isAnswered) {
      $.ui.toast(`彙整失敗：${r.reason}`)
      return
    }
    const { conflicts, reply } = parseCompose(r.text)
    if (conflicts.length) {
      usage.conflicted.add(now.id)
      await setRound($, held => (held && held.id === now.id ? { ...held, reply, conflicts } : held))
      $.ui.toast('Decide：這一輪的決定有矛盾，先沒有送出，請看 Decide 分頁')
      return
    }
    await sendReply($, { ...now, reply: now.conflicts?.length ? '' : now.reply }, reply, surface, extra !== '')
  } finally {
    await update($, decideBusy, () => '')
  }
}

const sendAnyway = async ($: EngineInterface, surface: RenderSurface) => {
  const now = await read($, round)
  if (!now || !now.reply || (await read($, decideBusy))) return
  await sendReply($, { ...now, reply: '' }, now.reply, surface)
}

const REVIEW_MODELS: ReviewModel[] = ['opus', 'sonnet']

// The model the Review button uses, from /config, first; the other is the comparison offered after a review.
const reviewOrder = (): ReviewModel[] => [settings.reviewModel, ...REVIEW_MODELS.filter(m => m !== settings.reviewModel)]

// The session's prompts before the recent turns, each with the lines History keeps for it: what was asked and what Claude
// did. The list History already read is used; with History and Outputs off, the transcript is read here.
const earlierTurns = async ($: EngineInterface, recent: Prompt[]): Promise<EarlierTurn[]> => {
  let list = await read($, prompts)
  if (!list.length) {
    const path = await transcript($)
    if (!path) return []
    const { size } = await $.fs.stat(path)
    list = promptsOf(await readLines(size, (offset, length) => $.fs.read(path, { offset, length })))
  }
  const skip = new Set(recent.slice(-3).map(p => p.uuid))
  const firstRecent = recent.slice(-3)[0]?.at ?? ''
  const asked = { ...(((await $.store.get('summaries')) ?? {}) as Record<string, string>), ...(await read($, summaries)) }
  const did = { ...(((await $.store.get('works')) ?? {}) as Record<string, string>), ...(await read($, works)) }
  return list
    .filter(p => !skip.has(p.uuid) && (!firstRecent || p.at < firstRecent))
    .map(p => ({ at: p.at, text: p.text, summary: asked[p.uuid], work: did[p.uuid] }))
}

const reviewDraft = async ($: EngineInterface, model: ReviewModel, isAgain = false) => {
  if (await read($, promptBusy)) return
  const draft = (await $.prompt.read().catch(() => ({ text: '' }))).text.trim()
  if (!draft) {
    $.ui.toast('Prompt：主輸入框是空的，先打好草稿再按 Review')
    return
  }
  const held = await read($, promptReviews)
  if (!isAgain && held?.draft === draft && held.by[model]) {
    await update($, promptReviews, now => (now ? { ...now, showing: model } : now))
    return
  }
  await update($, promptBusy, () => `review:${model}`)
  try {
    const known = held?.draft === draft ? Object.values(held.by)[0]?.background : undefined
    const recent = known === undefined ? await lastTurns($).catch(() => []) : []
    const background = known ?? draftBackground(recent, await earlierTurns($, recent).catch(() => []))
    // The engine refuses to send to a model the account or its settings block (a rejection, not an answer): Opus then
    // falls back to Sonnet, so the button still does something, and says why.
    let used = model
    let r = await $.model.complete({ model, prompt: promptReviewPrompt(draft, background), maxTokens: 4000, effort: 'medium' }).catch((err: unknown) => err as Error)
    if (r instanceof Error && model === 'opus') {
      $.ui.toast(`Prompt：Opus 不能用（${r.message}），改用 Sonnet review`)
      used = 'sonnet'
      await update($, promptBusy, () => 'review:sonnet')
      r = await $.model.complete({ model: used, prompt: promptReviewPrompt(draft, background), maxTokens: 4000, effort: 'medium' }).catch((err: unknown) => err as Error)
    }
    if (r instanceof Error) {
      $.ui.toast(`Prompt：${MODEL_NAMES[used]} 不能用（${r.message}）`)
      return
    }
    const parsed = r.isAnswered ? parsePromptReview(r.text) : undefined
    if (!parsed) {
      $.ui.toast(`Prompt：${MODEL_NAMES[used]} 的 review 失敗${r.isAnswered ? '（格式不對）' : `（${r.reason}）`}，可以再按一次`)
      return
    }
    const review = newReview(used, draft, new Date().toISOString(), parsed, background)
    await update($, promptReviews, now => ({ draft, showing: used, by: { ...(now?.draft === draft ? now.by : {}), [used]: review } }))
  } finally {
    await update($, promptBusy, () => '')
  }
}

const changeReview = async ($: EngineInterface, model: ReviewModel, change: (review: NonNullable<PromptReviews['by'][ReviewModel]>) => NonNullable<PromptReviews['by'][ReviewModel]>) => {
  await update($, promptReviews, now => {
    const review = now?.by[model]
    return now && review ? { ...now, by: { ...now.by, [model]: change(review) } } : now
  })
}

const rewriteDraft = async ($: EngineInterface, surface: RenderSurface) => {
  const held = await read($, promptReviews)
  const review = held?.by[held.showing]
  if (!held || !review || (await read($, promptBusy))) return
  const box = (await $.prompt.read().catch(() => ({ text: '' }))).text.trim()
  const draft = box && box !== review.rewrite ? box : review.draft
  await update($, promptBusy, () => 'rewrite')
  try {
    const r = await $.model.complete({ model: review.model, prompt: rewritePrompt(review, draft), maxTokens: 4000, effort: 'medium' }).catch((err: unknown) => err as Error)
    if (r instanceof Error) {
      $.ui.toast(`Prompt：${MODEL_NAMES[review.model]} 不能用（${r.message}），改寫沒有做`)
      return
    }
    const text = r.isAnswered ? cleanRewrite(r.text) : ''
    if (!text) {
      $.ui.toast(`Prompt：改寫失敗${r.isAnswered ? '（格式不對）' : `（${r.reason}）`}，可以再按一次`)
      return
    }
    await changeReview($, review.model, now => ({ ...now, rewrite: text }))
    const filled = await $.prompt.fill({ text, mode: 'replace' })
    if (filled.isFilled) {
      $.ui.toast('Prompt：改好的版本已放進輸入框，看過、改過再按 Enter')
      return
    }
    const why = REFUSED[filled.refusal ?? ''] ?? '原因不明'
    const copied = await $.ui.copy({ text, surface })
    $.ui.toast(copied.isCopied ? `沒能放進輸入框（${why}），已複製到剪貼簿，回到輸入框按 Cmd+V 貼上` : `沒能放進輸入框（${why}），也沒能複製；改好的版本在 Prompt 分頁`)
  } finally {
    await update($, promptBusy, () => '')
  }
}

const refresh = async ($: EngineInterface) => {
  if (busy) return
  busy = true
  try {
    const path = await transcript($)
    if (!path) return
    const { size } = await $.fs.stat(path)
    const lines = await readLines(size, (offset, length) => $.fs.read(path, { offset, length }))
    const list = promptsOf(lines)
    // A subagent's own transcript sits beside this one: what it published or wrote counts as this session's output.
    const helpers = await subagentLines($, path).catch(() => [])
    const things = byTime(artifactsOf([...lines, ...helpers]))
    const home = (await $.env.get('HOME').catch(() => undefined)) ?? ''
    const docs = byTime(markdownsOf([...lines, ...helpers], home))
    const candidates = pdfsOf([...lines, ...helpers], home)
    const papers = byTime(madePdfs(candidates, await changedTimes($, candidates.map(c => c.url))))
    await update($, prompts, () => list)
    await update($, made, () => things)
    await update($, markdowns, () => docs)
    await update($, pdfs, () => papers)
    await nameArtifacts($, things)
    await nameArtifacts($, docs, MARKDOWN_PROMPT)
    await nameArtifacts($, papers, PDF_PROMPT)
    const all = await projectOutputs($, path, home).catch(() => undefined)
    if (all) {
      await update($, projectMade, () => all.things)
      await update($, projectMarkdowns, () => all.docs)
      await update($, projectPdfs, () => all.papers)
    }
    await summarize($, list)
    if (all) {
      await nameArtifacts($, all.things)
      await nameArtifacts($, all.docs, MARKDOWN_PROMPT)
      await nameArtifacts($, all.papers, PDF_PROMPT)
    }
  } finally {
    busy = false
  }
}

// The prompts whose reply is being summed up now, so a click and the end of a turn do not both ask Haiku.
const summing = new Set<string>()

// What Claude did for one prompt, in one to three sentences from Haiku: kept in the store, so each prompt is summed up once.
const summarizeWork = async ($: EngineInterface, p: Prompt): Promise<boolean> => {
  const stored = ((await $.store.get('works')) ?? {}) as Record<string, string>
  if (stored[p.uuid]) {
    await update($, works, all => ({ ...all, [p.uuid]: stored[p.uuid]! }))
    return true
  }
  if ((await read($, works))[p.uuid]) return true
  if (summing.has(p.uuid)) return true
  summing.add(p.uuid)
  try {
    const r = await $.model.complete({ model: 'haiku', prompt: workPrompt(p), maxTokens: 300, effort: 'low' })
    if (!r.isAnswered) return false
    const line = r.text.trim()
    await update($, works, all => ({ ...all, [p.uuid]: line }))
    const now = ((await $.store.get('works')) ?? {}) as Record<string, string>
    await $.store.set('works', { ...now, [p.uuid]: line })
    return true
  } finally {
    summing.delete(p.uuid)
  }
}

// When a turn ends, the reply to the last prompt is whole: it is summed up then, read fresh from the transcript.
const summarizeLastTurn = async ($: EngineInterface) => {
  const last = (await lastTurns($)).at(-1)
  if (last?.uuid && last.work.trim()) await summarizeWork($, last)
}

const toggle = async ($: EngineInterface, p: Prompt) => {
  const now = await update($, opened, list => (list.includes(p.uuid) ? list.filter(u => u !== p.uuid) : [...list, p.uuid]))
  if (!now.includes(p.uuid)) return
  if (await summarizeWork($, p)) return
  await update($, opened, list => list.filter(u => u !== p.uuid))
  $.ui.toast('摘要失敗，再點一次重試')
}

const SOURCES: [Thread['items'][number]['from'], string][] = [['decide', 'Decide'], ['chat', '聊天'], ['me', '手動勾'], ['review', 'Claude 檢查'], ['', '其他']]

const threads = atom({ plugin: 'ya-panes', key: 'threads' } as const, [] as Thread[], { shape: 'threads-3' })
const currentThread = atom({ plugin: 'ya-panes', key: 'currentThread' } as const, '', { shape: 'current-thread-1' })
const threadBusy = atom({ plugin: 'ya-panes', key: 'threadBusy' } as const, false, { shape: 'thread-busy-1' })
const threadMeta = atom({ plugin: 'ya-panes', key: 'threadMeta' } as const, { earlier: [] as Earlier[], note: '', also: {} as Record<string, string[]>, elsewhere: {} as Record<string, string> }, { shape: 'thread-meta-3' })
const treeStates = atom({ plugin: 'ya-panes', key: 'treeStates' } as const, {} as Record<string, TreeState>, { shape: 'tree-states-1' })
const threadMarks = atom({ plugin: 'ya-panes', key: 'threadMarks' } as const, {} as Record<string, ThreadMarks>, { shape: 'thread-marks-1' })
const openThreads = atom({ plugin: 'ya-panes', key: 'openThreads' } as const, [] as string[], { shape: 'open-threads-1' })

const THREAD_TAIL = 200000
const THREAD_TAIL_MAX = 12800000
const EARLIER_SHOWN = 3

const threadKey = async ($: EngineInterface) => `threads:${await $.session.id()}`

let isThreadsLoaded = false

const loadThreads = async ($: EngineInterface) => {
  if (isThreadsLoaded) return
  isThreadsLoaded = true
  sharing.me = await $.session.id()
  const stored = (await $.store.get(await threadKey($))) as { list?: unknown; current?: string; taken?: unknown; synced?: unknown } | undefined
  if (Array.isArray(stored?.taken)) place.taken = stored.taken.filter((x): x is string => typeof x === 'string')
  if (stored?.synced && typeof stored.synced === 'object') sharing.synced = stored.synced as Record<string, Shape>
  if (stored && Array.isArray(stored.list) && !(await read($, threads)).length) {
    const list = upgradeThreads(stored.list)
    await update($, threads, () => list)
    await update($, currentThread, () => stored.current ?? '')
  } else if (withItemIds(await read($, threads)) !== (await read($, threads))) await update($, threads, withItemIds)
  await loadEarlier($).catch(() => undefined)
}

const adoptThread = async ($: EngineInterface, from: { session: string; id: string }) => inOrder(async () => {
  if (from.session === (await $.session.id())) return
  await loadThreads($)
  if ((await read($, threads)).some(t => t.id === from.id)) return
  const stored = (await $.store.get(`threads:${from.session}`)) as { list?: unknown } | undefined
  const branch = branchOf(upgradeThreads(stored?.list), from.id).map(t => ({ ...t, shared: t.shared || `${from.session}/${t.id}` }))
  if (!branch.length) return
  await update($, threads, list => adoptBranch(list, branch))
  await update($, currentThread, () => from.id)
  await saveThreads($)
  await markJoined($, from.session, branch)
  if (branch[0]!.handoff) void markHandoff($, branch[0]!.handoff, 'taken').catch(() => undefined)
  logUsage($, 'threads.adopted', '', { threads: branch.length, open: branch.reduce((n, t) => n + openOf(t).length, 0) })
})

const markHandoff = async ($: EngineInterface, path: string, status: 'taken' | 'done') => {
  const home = await $.env.get('HOME').catch(() => undefined)
  if (!home) return
  const text = await $.fs.read(`${home}/${path}`).catch(() => undefined)
  if (text === undefined) return
  const next = withStatus(text, status, status === 'taken' ? await $.session.id() : undefined)
  if (next !== text) await $.fs.write(`${home}/${path}`, next)
}

const settleHandoff = async ($: EngineInterface, id: string) => {
  const thread = (await read($, threads)).find(t => t.id === id)
  if (!thread?.handoff) return
  const from = thread.handoff
  const to = thread.isDone ? doneDir(from) : undoneDir(from)
  if (to === from) return
  const home = await $.env.get('HOME').catch(() => undefined)
  if (!home) return
  const text = await $.fs.read(`${home}/${from}`).catch(() => undefined)
  if (text === undefined) return
  await $.fs.write(`${home}/${from}`, withStatus(text, thread.isDone ? 'done' : 'taken'))
  const r = await $.process.run([...MOVE_HANDOFF, home, from, to], { timeoutMs: 10000 }).catch(() => undefined)
  if (r?.exitCode !== 0) return
  await editThread($, id, t => ({ ...t, handoff: to }))
  await inOrder(async () => {
    await update($, threads, list => list.map(movedDoc(`${home}/${from}`, `${home}/${to}`)))
    await saveThreads($)
  })
}

const place = { dir: '', group: '', root: '', taken: [] as string[] }

const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))

const groupFor = async ($: EngineInterface, dir: string): Promise<string> => {
  const r = await $.process.run(['git', '-C', dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { timeoutMs: 5000 }).catch(() => undefined)
  return groupOf(dir, r?.stdout ?? '', r?.exitCode ?? 1)
}

const myGroup = async ($: EngineInterface) => {
  if (!place.dir) place.dir = (await startDir($).catch(() => '')) || (await $.session.cwd())
  if (!place.group) place.group = await groupFor($, place.dir)
  return place.group
}

const branchNow = async ($: EngineInterface): Promise<ItemBranch | undefined> => {
  if (!(await myGroup($)).startsWith('git:')) return undefined
  const r = await $.process.run(['git', '-C', place.dir, 'rev-parse', '--abbrev-ref', 'HEAD', 'HEAD'], { timeoutMs: 5000 }).catch(() => undefined)
  const [name, commit] = (r?.exitCode === 0 ? r.stdout : '').split('\n').map(x => x.trim())
  return commit ? { name: name === 'HEAD' ? '' : name ?? '', commit } : undefined
}

const FIND_TRANSCRIPTS = ['/bin/sh', '-c', 'root="$1"; shift; for id; do for f in "$root"/*/"$id".jsonl; do [ -f "$f" ] && echo "$id $f" && break; done; done', 'sh'] as const
const LIVE_SESSIONS = ['/bin/sh', '-c', String.raw`for f in "$1"/*.json; do p=$(basename "$f" .json); kill -0 "$p" 2>/dev/null || continue; id=$(sed -n 's/.*"sessionId":"\([^"]*\)".*/\1/p' "$f"); [ -n "$id" ] && echo "$id"; done`, 'sh'] as const

const placesOf = async ($: EngineInterface, ids: string[], projects: string): Promise<Record<string, string>> => {
  const known = ((await $.store.get('threadPlaces')) ?? {}) as Record<string, string>
  const missing = ids.filter(id => known[id] === undefined)
  if (!missing.length || !projects) return known
  const r = await $.process.run([...FIND_TRANSCRIPTS, projects, ...missing], { timeoutMs: 10000 }).catch(() => undefined)
  const paths = new Map((r?.stdout ?? '').split('\n').filter(Boolean).map(line => [line.slice(0, line.indexOf(' ')), line.slice(line.indexOf(' ') + 1)] as const))
  const groups = new Map<string, string>()
  const found: Record<string, string> = {}
  for (const id of missing) {
    const path = paths.get(id)
    const head = path ? await $.fs.read(path, { length: 65536 }).catch(() => '') : ''
    const dir = firstCwd(head) ?? ''
    if (dir && !groups.has(dir)) groups.set(dir, await groupFor($, dir))
    found[id] = dir ? groups.get(dir)! : ''
  }
  const all = { ...known, ...found }
  await $.store.set('threadPlaces', all)
  return all
}

const liveSessions = async ($: EngineInterface, projects: string): Promise<Set<string>> => {
  if (!projects) return new Set()
  const r = await $.process.run([...LIVE_SESSIONS, `${dirOf(projects)}/sessions`], { timeoutMs: 5000 }).catch(() => undefined)
  return new Set((r?.stdout ?? '').split('\n').map(x => x.trim()).filter(Boolean))
}

const BRANCH_STATES = ['/bin/sh', '-c', String.raw`dir="$1"; cur="$2"; shift 2
while [ $# -gt 1 ]; do n="$1"; c="$2"; shift 2
  if [ -n "$n" ] && [ "$n" = "$cur" ]; then s=here
  elif [ -n "$n" ] && git -C "$dir" show-ref --verify -q "refs/heads/$n"; then
    if ! git -C "$dir" merge-base --is-ancestor "refs/heads/$n" HEAD 2>/dev/null; then s=other
    elif [ "$(git -C "$dir" rev-parse "refs/heads/$n")" = "$c" ] && git -C "$dir" worktree list --porcelain | grep -qx "branch refs/heads/$n"; then s=other
    else s=here; fi
  elif git -C "$dir" merge-base --is-ancestor "$c" HEAD 2>/dev/null; then s=here
  elif [ -z "$n" ] && git -C "$dir" cat-file -e "$c^{commit}" 2>/dev/null; then s=other
  else s=gone; fi
  echo "$s $n@$c"
done`, 'sh'] as const

const byBranch = async ($: EngineInterface, found: Earlier[]): Promise<Earlier[]> => {
  const branches = branchesOf(found)
  if (!branches.length) return found
  const now = await branchNow($).catch(() => undefined)
  if (!now) return found
  const r = await $.process.run([...BRANCH_STATES, place.dir, now.name, ...branches.flatMap(b => [b.name, b.commit])], { timeoutMs: 10000 }).catch(() => undefined)
  return r?.exitCode === 0 ? splitByBranch(found, parseBranchStates(r.stdout)) : found
}

const loadEarlier = async ($: EngineInterface) => {
  const me = await $.session.id()
  const group = await myGroup($)
  const projects = dirOf(dirOf(await transcript($).catch(() => '')))
  const ids = (await $.store.keys()).filter(k => k.startsWith('threads:')).map(k => k.slice(8)).filter(id => id !== me)
  const records = new Map<string, { list?: unknown; group?: string }>()
  for (const id of ids) records.set(id, ((await $.store.get(`threads:${id}`)) ?? {}) as { list?: unknown; group?: string })
  const places = await placesOf($, ids.filter(id => !records.get(id)!.group), projects)
  const live = await liveSessions($, projects)
  const shelves: Shelf[] = []
  for (const id of ids) shelves.push({ session: id, list: upgradeThreads(records.get(id)!.list), group: records.get(id)!.group || places[id] || '', isLive: live.has(id), also: live.has(id) ? (((await $.store.get(`alsoIn:${id}`)) ?? {}) as Record<string, string[]>) : {} })
  void importWeb($, shelves, me).catch(() => undefined)
  const found = await byBranch($, earlierOf(shelves, me, group, await read($, threads), place.taken))
  await update($, threadMeta, m => ({ ...m, earlier: found }))
}

// The web page (server/) reads a SQLite copy of every session's threads; this session writes its own,
// and imports the sessions that are closed or not yet written by their own mod.
const web = { home: '', workspace: '', surface: '', isRead: false }

const readWebPlace = async ($: EngineInterface) => {
  if (web.isRead) return
  web.home = (await $.env.get('HOME').catch(() => undefined)) ?? ''
  web.workspace = (await $.env.get('CMUX_WORKSPACE_ID').catch(() => undefined)) ?? ''
  web.surface = (await $.env.get('CMUX_SURFACE_ID').catch(() => undefined)) ?? ''
  web.isRead = true
}

const runWebSql = async ($: EngineInterface, sql: string) => {
  await readWebPlace($)
  if (!web.home) return undefined
  const db = webDbPath(web.home)
  return $.process.run(['/bin/sh', '-c', 'mkdir -p "$(dirname "$1")"', 'sh', db], { timeoutMs: 5000 })
    .then(() => $.process.run([SQLITE, db], { stdin: sql, timeoutMs: 15000 }))
}

const writeWeb = async ($: EngineInterface, sessions: WebSession[]) => {
  if (!sessions.length) return
  await runWebSql($, writeSql(sessions, new Date().toISOString()))
}

const importWeb = async ($: EngineInterface, shelves: Shelf[], me: string) => {
  const r = await runWebSql($, STAMPS_SQL)
  if (r?.exitCode !== 0) return
  await writeWeb($, importable(shelves, parseStamps(r.stdout), me))
}

const refreshAlso = async ($: EngineInterface) => {
  const me = await $.session.id()
  const also = ((await $.store.get(`alsoIn:${me}`)) ?? {}) as Record<string, string[]>
  const elsewhere = ((await $.store.get(`movedElsewhere:${me}`)) ?? {}) as Record<string, string>
  const now = await read($, threadMeta)
  if (JSON.stringify(now.also) !== JSON.stringify(also) || JSON.stringify(now.elsewhere) !== JSON.stringify(elsewhere)) await update($, threadMeta, m => ({ ...m, also, elsewhere }))
}

const takeEarlier = async ($: EngineInterface, session: string, id: string, isLive: boolean) => inOrder(async () => {
  const stored = ((await $.store.get(`threads:${session}`)) ?? {}) as { list?: unknown }
  const list = upgradeThreads(stored.list)
  const branch = branchOf(list, id).map(t => ({ ...t, origin: GATHERED, sources: [`${session}/${t.id}`], shared: t.shared || `${session}/${t.id}` }))
  if (!branch.length) return
  const gone = [...new Set([...branch.map(t => t.id), ...twinsOf(list, id)])]
  place.taken = [...place.taken, ...gone.map(x => `${session}/${x}`)]
  await update($, threads, held => adoptBranch(held, branch))
  if (!(await read($, currentThread))) await update($, currentThread, () => id)
  await saveThreads($)
  await markJoined($, session, branch)
  if (isLive) {
    const me = await $.session.id()
    const key = `alsoIn:${session}`
    let also = ((await $.store.get(key)) ?? {}) as Record<string, string[]>
    for (const t of branch) also = withAlso(also, t.id, me)
    await $.store.set(key, also)
  } else {
    const moved = new Set(gone)
    const at = new Date().toISOString()
    await $.store.set(`threads:${session}`, { ...stored, list: list.map(t => (moved.has(t.id) ? { ...t, movedAt: at } : t)) })
  }
  await loadEarlier($)
  logUsage($, 'threads.adopted', '', { threads: branch.length, open: branch.reduce((n, t) => n + openOf(t).length, 0), from: 'earlier', isLive })
})

const gathering = { isBusy: false }

const gatherEarlier = async ($: EngineInterface) => {
  if (gathering.isBusy) return
  const before = (await read($, threadMeta)).earlier
  const rows: Gathered[] = before.flatMap(b => gatherableOf(b).map(thread => ({ key: '', session: b.session, isLive: b.isLive, thread }))).map((r, n) => ({ ...r, key: `e${n + 1}` }))
  if (!rows.length) return
  gathering.isBusy = true
  await update($, threadMeta, m => ({ ...m, earlier: [], note: `⤵ Claude 正在整理之前 ${before.length} 個 session 的 ${rows.length} 條…` }))
  const started = Date.now()
  try {
    const group = await myGroup($)
    const since = rows.reduce((at, r) => (!at || (r.thread.since && r.thread.since < at) ? r.thread.since || at : at), '')
    const log = group.startsWith('git:') ? await $.process.run(['git', '-C', place.dir, 'log', '-n', '80', '--date=short', '--format=%ad %s', ...(since ? [`--since=${since}`] : [])], { timeoutMs: 5000 }).catch(() => undefined) : undefined
    const r = await $.model.complete({ model: 'sonnet', prompt: gatherPrompt(rows, await read($, threads), log?.exitCode === 0 ? log.stdout : ''), maxTokens: 6000, effort: 'medium' }).catch(() => undefined)
    const plan = r?.isAnswered ? parseGather(r.text) : undefined
    if (!plan) {
      await update($, threadMeta, m => ({ ...m, earlier: before, note: '⤵ 整理失敗，等一下再按一次' }))
      return
    }
    const stamp = Date.now().toString(36)
    const result = await inOrder(async () => {
      const applied = applyGather(await read($, threads), rows, plan, new Date().toISOString(), n => `g${stamp}${n}`)
      const gone: string[] = []
      for (const b of before) {
        const stored = ((await $.store.get(`threads:${b.session}`)) ?? {}) as { list?: unknown }
        const all = upgradeThreads(stored.list)
        for (const r of rows.filter(x => x.session === b.session)) for (const id of twinsOf(all, r.thread.id)) gone.push(`${b.session}/${id}`)
      }
      place.taken = [...new Set([...place.taken, ...gone])]
      const shared = applied.list.map(t => (t.shared || (t.sources ?? []).length !== 1 ? t : { ...t, shared: t.sources![0]! }))
      await update($, threads, () => shared)
      await saveThreads($)
      for (const b of before) await markJoined($, b.session, shared.filter(t => t.shared?.startsWith(`${b.session}/`)).map(t => ({ ...t, id: t.shared!.slice(b.session.length + 1) })))
      const me = await $.session.id()
      const at = new Date().toISOString()
      for (const b of before) {
        const ids = new Set(gone.filter(x => x.startsWith(`${b.session}/`)).map(x => x.slice(b.session.length + 1)))
        if (b.isLive) {
          const key = `alsoIn:${b.session}`
          let also = ((await $.store.get(key)) ?? {}) as Record<string, string[]>
          for (const id of ids) also = withAlso(also, id, me)
          await $.store.set(key, also)
        } else {
          const stored = ((await $.store.get(`threads:${b.session}`)) ?? {}) as { list?: unknown }
          await $.store.set(`threads:${b.session}`, { ...stored, list: upgradeThreads(stored.list).map(t => (ids.has(t.id) ? { ...t, movedAt: at } : t)) })
        }
      }
      return applied
    })
    await loadEarlier($)
    const closed = result.done + result.moot + result.same
    const mixed = before.reduce((n, b) => n + b.threads.length - gatherableOf(b).length, 0)
    await update($, threadMeta, m => ({ ...m, note: `⤵ 帶進來 ${rows.length} 條，整理成 ${result.made} 條${closed ? `；收掉 ${closed} 件（做完 ${result.done}、不用解 ${result.moot}、重複 ${result.same}），在各條的「已封存」和 🗄 封存區，收錯的點 ☑ 拿回來` : ''}${mixed ? `；${mixed} 條有事在還沒合併的分支上，沒有一起帶，要的話個別按 ⤵ 帶進來` : ''}` }))
    logUsage($, 'threads.gathered', '', { sessions: before.length, threads: rows.length, made: result.made, done: result.done, moot: result.moot, same: result.same, ms: Date.now() - started })
  } finally {
    gathering.isBusy = false
  }
}

const sharing = { synced: {} as Record<string, Shape>, pulledAt: 0, me: '' }

const logsOf = async ($: EngineInterface, shared: string): Promise<Logs> => {
  const prefix = `ops:${shared}:`
  const logs: Logs = {}
  for (const key of (await $.store.keys()).filter(k => k.startsWith(prefix))) logs[key.slice(prefix.length)] = upgradeOps(await $.store.get(key))
  return logs
}

const ADDITIVE = new Set(['add', 'check', 'later', 'doc'])

const syncShared = async ($: EngineInterface) => {
  const list = await read($, threads)
  if (!list.some(t => t.shared)) return
  const me = await $.session.id()
  const at = new Date().toISOString()
  const write = async (shared: string, logs: Logs) => { await $.store.set(opsKey(shared, me), logs[me] ?? []) }
  const pulled = new Map<string, { items: Thread['items']; docs: string[] }>()
  const marks: Record<string, ThreadMarks> = {}
  for (const t of list) {
    if (!t.shared) continue
    let logs = await logsOf($, t.shared)
    if (!Object.values(logs).some(ops => ops.length)) {
      logs = { ...logs, [me]: appendOps([], logs, [seedOf(t, at)], me) }
      await write(t.shared, logs)
      sharing.synced[t.id] = { items: t.items, movedAt: t.movedAt, isDone: t.isDone }
    }
    const known = sharing.synced[t.id]
    const start = foldOps(logs)
    const base: Shape = known ?? { items: start.items, movedAt: start.moved[me] ?? '', isDone: start.done[me] !== undefined, docs: start.docs }
    const drafts = diffOps(base, { ...t, docs: t.docs ?? [] }, at).filter(d => known || ADDITIVE.has(d.kind))
    if (drafts.length) {
      logs = { ...logs, [me]: appendOps(logs[me] ?? [], logs, drafts, me) }
      await write(t.shared, logs)
    }
    const folded = drafts.length ? foldOps(logs) : start
    sharing.synced[t.id] = { items: folded.items, movedAt: t.movedAt, isDone: t.isDone, docs: folded.docs }
    const others = (marked: Record<string, string>) => Object.fromEntries(Object.entries(marked).filter(([s]) => s !== me))
    marks[t.id] = { moved: others(folded.moved), done: others(folded.done), conflicts: folded.conflicts, resolved: folded.resolved, asks: folded.asks }
    if (JSON.stringify(folded.items) !== JSON.stringify(t.items) || JSON.stringify(folded.docs) !== JSON.stringify(t.docs ?? [])) pulled.set(t.id, { items: folded.items, docs: folded.docs })
    for (const item of folded.items) if (item.isDone && item.by && item.by !== me && item.by !== 'claude' && t.items.some(x => x.id === item.id && !x.isDone)) $.ui.toast(`另一個 session 勾掉了「${item.text}」`)
  }
  if (pulled.size) await update($, threads, held => held.map(t => { const got = pulled.get(t.id); if (!got) return t; const { docs: _, ...rest } = t; return { ...rest, items: got.items, ...(got.docs.length ? { docs: got.docs } : {}) } }))
  if (JSON.stringify(marks) !== JSON.stringify(await read($, threadMarks))) await update($, threadMarks, () => marks)
}

const writeOps = async ($: EngineInterface, shared: string, drafts: Draft[]) => inOrder(async () => {
  const me = await $.session.id()
  const logs = await logsOf($, shared)
  await $.store.set(opsKey(shared, me), appendOps(logs[me] ?? [], logs, drafts, me))
  await saveThreads($)
})

const resolving = new Set<string>()

const turnsOf = async ($: EngineInterface, session: string, shared: string, mine: Thread): Promise<Thread['turns']> => {
  if (session === (await $.session.id())) return mine.turns
  const stored = ((await $.store.get(`threads:${session}`)) ?? {}) as { list?: unknown }
  const there = upgradeThreads(stored.list).find(t => t.shared === shared || `${session}/${t.id}` === shared || t.id === mine.id)
  return there?.turns ?? []
}

const resolveOne = async ($: EngineInterface, thread: Thread, c: Conflict) => {
  const at = new Date().toISOString()
  if (isThreadLevel(c)) return writeOps($, thread.shared!, [resolveDraft(c, { label: '留著', isDone: false }, '另一個 session 談完或移出時新增的，留著不收', at)])
  const flag = redFlagOf(c)
  if (flag) return writeOps($, thread.shared!, [askDraft(c, flag, at)])
  const item = thread.items.find(i => i.id === c.item)?.text ?? ''
  const prompt = conflictPrompt(c, item, thread.title, await turnsOf($, c.ops[0].session, thread.shared!, thread), await turnsOf($, c.ops[1].session, thread.shared!, thread))
  const r = await $.model.complete({ model: 'sonnet', prompt, maxTokens: 800, effort: 'medium' }).catch(() => undefined)
  const verdict = r?.isAnswered ? parseConflict(r.text) : undefined
  logUsage($, 'threads.conflict', '', { pick: verdict?.pick ?? '', isFailed: !verdict })
  if (!verdict) return
  if (verdict.pick === 'ask') return writeOps($, thread.shared!, [askDraft(c, verdict.why, at)])
  const outcome: Outcome = verdict.pick === 'merge' ? { label: verdict.answer, isDone: true, answer: verdict.answer } : outcomeOfOp(c.ops[verdict.pick === 'a' ? 0 : 1])
  await writeOps($, thread.shared!, [resolveDraft(c, outcome, verdict.why, at)])
  $.ui.toast(`Claude 解了「${thread.title}」的一個衝突：${verdict.why}`)
}

const resolveConflicts = async ($: EngineInterface) => {
  const marks = await read($, threadMarks)
  const list = await read($, threads)
  const waiting = list.flatMap(t => (marks[t.id]?.conflicts ?? []).filter(c => !(marks[t.id]?.asks ?? []).some(a => c.ops.every(op => a.of.includes(refOf(op))))).map(c => ({ t, c, key: `${t.shared}|${c.ops.map(refOf).join(',')}` }))).filter(x => !resolving.has(x.key))
  if (!waiting.length) return
  const me = await $.session.id()
  const live = await liveSessions($, dirOf(dirOf(await transcript($).catch(() => ''))))
  for (const { t, c, key } of waiting) {
    if (!resolverOf(c, live, me)) continue
    resolving.add(key)
    await resolveOne($, t, c).catch(() => undefined)
  }
}

const reaskConflict = async ($: EngineInterface, thread: Thread, itemId: string) => {
  const r = [...(await read($, threadMarks))[thread.id]?.resolved ?? []].reverse().find(x => x.item === itemId && !x.isMine)
  if (!r || !thread.shared) return
  const logs = await logsOf($, thread.shared)
  const ops = Object.values(logs).flat().filter(op => r.of.includes(refOf(op)))
  if (ops.length < 2) return
  const c: Conflict = { item: itemId, ops: [ops[0]!, ops[1]!] }
  const claude = thread.items.find(i => i.id === itemId)
  await writeOps($, thread.shared, [askDraft(c, `你不同意 Claude 的解法（${r.why}）`, new Date().toISOString(), claude?.isDone ? [{ label: `Claude 的：${claude.answer}`, isDone: true, answer: claude.answer }] : [])])
}

const pickConflict = async ($: EngineInterface, threadId: string, ask: Ask, outcome: Outcome) => {
  const thread = (await read($, threads)).find(t => t.id === threadId)
  if (!thread?.shared) return
  await writeOps($, thread.shared, [{ kind: 'resolve', item: ask.item, of: ask.of, isDone: outcome.isDone, ...(outcome.answer !== undefined ? { answer: outcome.answer } : {}), ...(outcome.when !== undefined && !outcome.isDone ? { when: outcome.when } : {}), why: '你在 Decide 選的', at: new Date().toISOString(), from: 'me' }])
  logUsage($, 'threads.conflict', '', { pick: 'me' })
}

const SYNC_MARK = /〔主線同步 ([^\s〕]+) (移出|談完)〕/

const liveFor = async ($: EngineInterface, shared: string): Promise<string[]> => {
  const me = await $.session.id()
  const prefix = `ops:${shared}:`
  const peers = (await $.store.keys()).filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length)).filter(s => s !== me)
  if (!peers.length) return []
  const live = await liveSessions($, dirOf(dirOf(await transcript($).catch(() => ''))))
  return peers.filter(s => live.has(s))
}

const tellPeers = async ($: EngineInterface, thread: Thread, what: '移出' | '談完'): Promise<number> => {
  if (!thread.shared) return 0
  let told = 0
  for (const sessionId of await liveFor($, thread.shared)) {
    const r = await $.session.send({ to: { sessionId }, text: `〔主線同步 ${thread.shared} ${what}〕「${thread.title}」在另一個 session ${what === '移出' ? '移到新 session 了' : '談完了'}` }).catch(() => undefined)
    if (r?.isDelivered) told++
  }
  return told
}

const markJoined = async ($: EngineInterface, session: string, branch: Thread[]) => {
  if (!branch.length || session === (await $.session.id())) return
  const key = `joined:${session}`
  const held = ((await $.store.get(key)) ?? {}) as Record<string, string>
  await $.store.set(key, { ...held, ...Object.fromEntries(branch.filter(t => t.shared).map(t => [t.id, t.shared!])) })
}

const saveThreads = async ($: EngineInterface) => {
  const group = await myGroup($)
  await syncShared($).catch(() => undefined)
  await $.store.set(await threadKey($), { list: await read($, threads), current: await read($, currentThread), group, dir: place.dir, taken: place.taken, synced: sharing.synced })
  void readWebPlace($).then(async () => writeWeb($, [{ id: await $.session.id(), group, dir: place.dir, workspace: web.workspace, surface: web.surface, list: await read($, threads) }])).catch(() => undefined)
  if (Object.values(await read($, threadMarks)).some(m => m.conflicts.length)) void resolveConflicts($).catch(() => undefined)
}

const PULL_EVERY = 3000

const pullShared = async ($: EngineInterface, isForced = false) => {
  if (!isForced && Date.now() - sharing.pulledAt < PULL_EVERY) return
  sharing.pulledAt = Date.now()
  await inOrder(async () => {
    await loadThreads($)
    const me = await $.session.id()
    const also = ((await $.store.get(`alsoIn:${me}`)) ?? {}) as Record<string, string[]>
    const joined = ((await $.store.get(`joined:${me}`)) ?? {}) as Record<string, string>
    const list = await read($, threads)
    const named = list.map(t => (t.shared ? t : (s => (s ? { ...t, shared: s } : t))(shareOf(t, me, also, joined))))
    if (named.some((t, i) => t !== list[i])) await update($, threads, () => named)
    if (named.some(t => t.shared)) await saveThreads($)
  })
}

let threadChain: Promise<unknown> = Promise.resolve()

const inOrder = <T,>(work: () => Promise<T>): Promise<T> => {
  const next = threadChain.then(work, work)
  threadChain = next.catch(() => undefined)
  return next
}

const threadLines = async ($: EngineInterface): Promise<{ id: string; title: string }[]> => {
  if (!settings.isThreads) return []
  await loadThreads($).catch(() => undefined)
  return (await read($, threads)).filter(t => !isArchived(t)).map(t => ({ id: t.id, title: t.title }))
}

const settleRound = async ($: EngineInterface, done: Round) => inOrder(async () => {
  await loadThreads($)
  const decisions = [...decisionsOf(done), ...pendingOf(done)]
  const list = await read($, threads)
  const hasOpen = list.some(t => !isArchived(t) && openOf(t).length > 0)
  const r = hasOpen ? await $.model.complete({ model: 'haiku', prompt: settlePrompt(list, decisions), maxTokens: 1500, effort: 'low' }).catch(() => undefined) : undefined
  const settled = r?.isAnswered ? parseSettle(r.text) : []
  const stamp = Date.now().toString(36)
  const current = await read($, currentThread)
  const branch = await branchNow($).catch(() => undefined)
  await update($, threads, held => stampBranch(held, settleThreads(held, decisions, settled, current, new Date().toISOString(), n => `d${stamp}${n}`, list), branch))
  await saveThreads($)
})

// The end of the transcript, reaching back until it holds the last question: long tool output or attachments
// after a question can fill the first window, and then the question is read again with a wider one.
const tailLines = async ($: EngineInterface): Promise<string[]> => {
  const path = (await $.session.info()).transcriptPath
  if (!path) return []
  const { size } = await $.fs.stat(path)
  for (let span = THREAD_TAIL; ; span *= 4) {
    const start = Math.max(0, size - span)
    const read = await readLines(size - start, (offset, length) => $.fs.read(path, { offset: start + offset, length }))
    const lines = start ? read.slice(1) : read
    if (!start || span >= THREAD_TAIL_MAX || promptsOf(lines).length) return lines
  }
}

const lastAsked = async ($: EngineInterface): Promise<string> => promptsOf(await tailLines($)).at(-1)?.text ?? ''

const repoRoot = async ($: EngineInterface): Promise<string> => {
  if (place.root) return place.root
  await myGroup($)
  const r = await $.process.run(['git', '-C', place.dir, 'rev-parse', '--show-toplevel'], { timeoutMs: 5000 }).catch(() => undefined)
  place.root = (r?.exitCode === 0 ? r.stdout.trim() : '') || place.dir
  return place.root
}

const turnDocs = async ($: EngineInterface, lines: string[]): Promise<string[]> => {
  const home = (await $.env.get('HOME').catch(() => undefined)) ?? ''
  return docsOfTurn(lines, home, [home ? `${home}/${HANDOFFS}` : '', await repoRoot($).catch(() => '')])
}

const splitting = new Set<string>()

const reviewSplit = async ($: EngineInterface, id: string, turn: string, isManual = false) => {
  const list = await read($, threads)
  const thread = list.find(t => t.id === id)
  if (!thread || isArchived(thread) || splitting.has(id)) return
  splitting.add(id)
  if (isManual) await update($, threadMeta, m => ({ ...m, note: `🔎 Sonnet 正在判斷「${thread.title}」該不該另開 session…` }))
  const started = Date.now()
  try {
    const r = await $.model.complete({ model: 'sonnet', prompt: splitPrompt(thread, list), maxTokens: 800, effort: 'medium' }).catch(() => undefined)
    if (!r?.isAnswered) {
      if (isManual) await update($, threadMeta, m => ({ ...m, note: '🔎 判斷失敗，等一下再按一次' }))
      return
    }
    const verdict = parseSplit(r.text)
    await editThread($, id, t => ({ ...t, split: verdict?.reason ?? '' }))
    if (isManual) await update($, threadMeta, m => ({ ...m, note: verdict ? `🔎「${thread.title}」建議另開 session，展開那條就有移過去的按鈕` : `🔎 Sonnet 判斷「${thread.title}」先不用另開 session` }))
    logUsage($, 'threads.split', turn, { isSplit: verdict !== undefined, open: openOf(thread).length, turns: thread.turns.length, ms: Date.now() - started, isManual })
  } finally {
    splitting.delete(id)
  }
}

const reviewing = { turns: 0, isBusy: false }

const reviewThreads = async ($: EngineInterface, turn: string, isManual: boolean) => {
  if (reviewing.isBusy) return
  const list = await read($, threads)
  if (!openTotal(list)) {
    if (isManual) $.ui.toast('沒有還沒談完的事')
    return
  }
  reviewing.isBusy = true
  reviewing.turns = 0
  await update($, threadMeta, m => ({ ...m, note: '🔎 檢查中…' }))
  const started = Date.now()
  try {
    const r = await $.model.complete({ model: 'sonnet', prompt: reviewPrompt(list), maxTokens: 3000, effort: 'medium' }).catch(() => undefined)
    if (!r?.isAnswered) {
      await update($, threadMeta, m => ({ ...m, note: '' }))
      if (isManual) $.ui.toast('檢查失敗，等一下再試')
      return
    }
    const verdicts = parseReview(r.text)
    const result = await inOrder(async () => {
      const applied = applyReview(await read($, threads), verdicts, new Date().toISOString(), list)
      await update($, threads, () => applied.list)
      await saveThreads($)
      return applied
    })
    const closed = result.done + result.moot + result.same
    if (closed) $.ui.toast(`🔎 檢查收掉 ${closed} 件（做完 ${result.done}、不用解 ${result.moot}、重複 ${result.same}），在各條的「已封存」`)
    await update($, threadMeta, m => ({ ...m, note: closed ? `🔎 剛檢查過：收掉 ${closed} 件（做完 ${result.done}、不用解 ${result.moot}、重複 ${result.same}），收錯的點 ☑ 拿回來` : isManual ? '🔎 剛檢查過：沒有可以收掉的' : '' }))
    logUsage($, 'threads.review', turn, { checked: openTotal(list), done: result.done, moot: result.moot, same: result.same, isManual, ms: Date.now() - started })
  } finally {
    reviewing.isBusy = false
  }
}

const trackThreads = async ($: EngineInterface, answer: string, turn = '') => inOrder(async () => {
  await loadThreads($)
  await update($, threadBusy, () => true)
  try {
    const lines = await tailLines($).catch(() => [] as string[])
    const asked = promptsOf(lines).at(-1)?.text ?? ''
    const docs = lines.length ? await turnDocs($, lines).catch(() => [] as string[]) : []
    const r = await $.model.complete({ model: 'haiku', prompt: threadPrompt(await read($, threads), asked, answer), maxTokens: 3000, effort: 'low' })
    const change = r.isAnswered ? parseThreads(r.text) : undefined
    if (!change) return
    const stamp = Date.now().toString(36)
    const at = new Date().toISOString()
    const before = await read($, threads)
    const merged = mergeThreads(before, change, at, n => `t${stamp}${n}`, asked)
    const branch = await branchNow($).catch(() => undefined)
    const list = stampBranch(before, merged.list, branch)
    await update($, threads, () => (merged.current ? withTurn(list, merged.current, asked, answer, at).map(t => (t.id === merged.current && docs.length ? withDocs(docs)(t) : t)) : list))
    if (merged.current) await update($, currentThread, () => merged.current)
    await saveThreads($)
    for (const id of merged.grown) void reviewSplit($, id, turn).catch(() => undefined)
    reviewing.turns += 1
    if (!reviewing.isBusy) await update($, threadMeta, m => ({ ...m, note: '' }))
    if (isReviewDue(reviewing.turns, await read($, threads))) void reviewThreads($, turn, false).catch(() => undefined)
  } finally {
    await update($, threadBusy, () => false)
  }
})

const editThread = async ($: EngineInterface, id: string, change: (t: Thread) => Thread) => inOrder(async () => {
  await update($, threads, list => list.map(t => (t.id === id ? change(t) : t)))
  await saveThreads($)
})

export const flipItem = (id: string) => (t: Thread): Thread => {
  if (!id) return t
  const items = t.items.map(item => (item.id !== id ? item : item.isDone ? { ...item, isDone: false, answer: '', at: '', from: '' as const } : { ...unlater(item), isDone: true, at: new Date().toISOString(), from: 'me' as const }))
  return { ...t, items, isDone: items.some(x => !x.isDone) ? false : t.isDone }
}

const markElsewhere = async ($: EngineInterface, thread: Thread) => {
  const me = await $.session.id()
  const at = new Date().toISOString()
  const marks = new Map<string, string[]>()
  const add = (session: string, id: string) => { if (session && session !== me) marks.set(session, [...(marks.get(session) ?? []), id]) }
  for (const source of thread.sources ?? []) add(source.slice(0, source.indexOf('/')), source.slice(source.indexOf('/') + 1))
  const also = ((await $.store.get(`alsoIn:${me}`)) ?? {}) as Record<string, string[]>
  for (const session of also[thread.id] ?? []) {
    const stored = ((await $.store.get(`threads:${session}`)) ?? {}) as { list?: unknown }
    for (const id of copiesOf(upgradeThreads(stored.list), `${me}/${thread.id}`)) add(session, id)
  }
  for (const [session, ids] of marks) {
    const key = `movedElsewhere:${session}`
    const held = ((await $.store.get(key)) ?? {}) as Record<string, string>
    await $.store.set(key, { ...held, ...Object.fromEntries(ids.map(id => [id, at])) })
  }
  return [...marks.values()].reduce((n, ids) => n + ids.length, 0)
}

const launch = async ($: EngineInterface, dir: string, command: string, title: string, surface: RenderSurface): Promise<'cmux' | 'copied' | string> => {
  const inCmux = await $.env.get('CMUX_WORKSPACE_ID').catch(() => undefined)
  if (inCmux) {
    const r = await $.process.run(['cmux', 'new-workspace', '--name', title.slice(0, 30), ...(dir ? ['--cwd', dir] : []), '--command', command], { timeoutMs: 10000 }).catch(() => undefined)
    if (r?.exitCode === 0) return 'cmux'
  }
  const copied = await $.ui.copy({ text: `${dir ? `cd ${quote(dir)} && ` : ''}${command}`, surface })
  return copied.isCopied ? 'copied' : copied.reason
}

const movedText = (how: 'cmux' | 'copied', marked: number) => `${how === 'cmux' ? '已在 cmux 開新的 workspace 接著談' : '已複製指令，貼到終端機就能開新的 session'}；這條標成「已移到新 session」並封存${marked ? `，另外 ${marked} 個 session 的同一條標上「已在另一個 session 移到新 session」` : ''}`

const MAKE_TREE = ['/bin/sh', '-c', String.raw`dir="$1"; slug="$2"
root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) || exit 3
git -C "$root" rev-parse --verify -q HEAD >/dev/null || exit 4
base=$(git -C "$root" rev-parse --abbrev-ref HEAD)
common=$(git -C "$root" rev-parse --path-format=absolute --git-common-dir)
case "$common" in */.git) main=$(dirname "$common") ;; *) main="$root" ;; esac
parent=$(dirname "$main"); repo=$(basename "$main"); s="$slug"; n=1
while [ -e "$parent/$repo-$s" ] || git -C "$root" show-ref --verify -q "refs/heads/thread/$s"; do n=$((n+1)); s="$slug-$n"; done
git -C "$root" worktree add -q -b "thread/$s" "$parent/$repo-$s" HEAD >&2 || exit 5
printf '%s\n%s\n%s\n%s\n%s\n%s\n' "$root" "$parent/$repo-$s" "thread/$s" "$base" "$main" "$(git -C "$root" remote get-url origin 2>/dev/null)"`, 'sh'] as const

const HANDOFF_SLOT = ['/bin/sh', '-c', String.raw`home="$1"; rel="$2"; stem="$3"
mkdir -p "$home/$rel" || exit 1
n=1; f="$stem.md"
while [ -e "$home/$rel/$f" ] || [ -e "$home/$rel/done/$f" ]; do n=$((n+1)); f="$stem-$n.md"; done
echo "$rel/$f"`, 'sh'] as const

const MOVE_HANDOFF = ['/bin/sh', '-c', String.raw`home="$1"; from="$2"; to="$3"
mkdir -p "$(dirname "$home/$to")" && mv "$home/$from" "$home/$to" || exit 1
proj=$(dirname "$home/$from"); case "$proj" in */done) proj=$(dirname "$proj") ;; esac
grep -rlF --include='*.md' "$from" "$proj" 2>/dev/null | while read -r f; do perl -pi -e 'BEGIN{$a=shift;$b=shift} s/\Q$a\E/$b/g' "$from" "$to" "$f"; done
exit 0`, 'sh'] as const

const TREE_STATE = ['/bin/sh', '-c', String.raw`root="$1"; dir="$2"; br="$3"; base="$4"; [ -n "$base" ] || base=HEAD
[ -d "$root" ] || { echo "0 0 1"; exit 0; }
e=0; [ -d "$dir" ] && e=1; b=0; m=1
if git -C "$root" show-ref --verify -q "refs/heads/$br"; then b=1; git -C "$root" merge-base --is-ancestor "$br" "$base" || m=0; fi
echo "$e $b $m"`, 'sh'] as const

const moving = new Set<string>()

const HANDOFF_LIST = ['/bin/sh', '-c', 'for f in "$1"/*.md; do [ -f "$f" ] && echo "$f"; done; exit 0', 'sh'] as const

const relatedDocs = async ($: EngineInterface, thread: Thread, folder: string): Promise<string[]> => {
  const r = await $.process.run([...HANDOFF_LIST, folder], { timeoutMs: 5000 }).catch(() => undefined)
  const paths = (r?.stdout ?? '').split('\n').map(x => x.trim()).filter(p => p && !(thread.docs ?? []).includes(p)).slice(0, 20)
  if (!paths.length) return []
  const files = await Promise.all(paths.map(async path => ({ name: fileName(path), head: await $.fs.read(path, { length: 2000 }).catch(() => '') })))
  const answer = await $.model.complete({ model: 'haiku', prompt: relatedDocsPrompt(thread, files), maxTokens: 200, effort: 'low' }).catch(() => undefined)
  return answer?.isAnswered ? parseRelated(answer.text, paths.length).map(n => paths[n - 1]!) : []
}

const noGitHint = async ($: EngineInterface, dir: string, hasRepo: boolean, surface: RenderSurface) => {
  const command = `cd ${quote(dir)} && ${hasRepo ? '' : 'git init && '}git add -A && git commit -m "Initial commit"`
  const copied = await $.ui.copy({ text: command, surface }).catch(() => ({ isCopied: false }))
  await update($, threadMeta, m => ({ ...m, note: `⇱ 移到新 session 會開一個 git worktree，但${hasRepo ? '這個 git repo 還沒有任何 commit' : '這個資料夾還不是 git repo'}。請先在終端機執行下面的指令${copied.isCopied ? '（已經複製起來了）' : ''}，再按一次「⇱ 移到新 session」：\n  ${command}` }))
}

const moveThread = async ($: EngineInterface, thread: Thread, surface: RenderSurface) => {
  if (moving.has(thread.id)) return
  moving.add(thread.id)
  try {
    const dir = (await startDir($).catch(() => '')) || (await $.session.cwd())
    await update($, threadMeta, m => ({ ...m, note: `⇱ 正在幫「${thread.title}」開 worktree…` }))
    const named = await $.model.complete({ model: 'haiku', prompt: `${SLUG_PROMPT}${thread.title}`, maxTokens: 60, effort: 'low' }).catch(() => undefined)
    const { slug, isFallback } = slugOf(named?.isAnswered ? named.text : undefined, thread.id)
    const r = await $.process.run([...MAKE_TREE, dir, slug], { timeoutMs: 20000 }).catch(() => undefined)
    if (r?.exitCode === 3 || r?.exitCode === 4) return await noGitHint($, dir, r.exitCode === 4, surface)
    const [root, treeDir, branch, base, main, remote] = r?.exitCode === 0 ? r.stdout.split('\n').map(x => x.trim()) : []
    if (!root || !treeDir || !branch) {
      await update($, threadMeta, m => ({ ...m, note: `⇱ 開 worktree 失敗，這條沒有移走：${r?.stderr.trim().slice(0, 200) || '沒有回應'}` }))
      return
    }
    const tree: Worktree = { root, dir: treeDir, branch, base: base === 'HEAD' ? '' : base ?? '' }
    const me = await $.session.id()
    const project = projectOf(remote ?? '', main ?? '', root)
    const day = dayOf(new Date())
    const home = await $.env.get('HOME').catch(() => undefined)
    const slot = home ? await $.process.run([...HANDOFF_SLOT, home, `${HANDOFFS}/${project}`, `${day}-${branch.replace(/^thread\//, '')}`], { timeoutMs: 5000 }).catch(() => undefined) : undefined
    const path = slot?.exitCode === 0 ? slot.stdout.trim() : ''
    const found = home ? await relatedDocs($, thread, `${home}/${HANDOFFS}/${project}`).catch(() => [] as string[]) : []
    await editThread($, thread.id, t => withDocs(found)({ ...t, worktree: tree, ...(path ? { handoff: path } : {}) }))
    const docs = ((await read($, threads)).find(t => t.id === thread.id)?.docs ?? []).map(d => tildeOf(d, home ?? ''))
    const text = `${handoffHead({ project, created: day, from: me, status: 'open', takenBy: '', threads: `${me}/${thread.id}` })}# ${thread.title}\n\n${handoffText(thread, await read($, threads), me, tree, docs)}\n`
    const isWritten = home && path ? await $.fs.write(`${home}/${path}`, text).then(() => true, () => false) : false
    const how = isWritten ? await launch($, treeDir, `claude ${quote(`讀 ~/${path}，接著談 ${markOf(me, thread.id)}${docs.length ? `。先讀這些文件，內容以文件為準：${docs.join('、')}` : ''}`)}`, thread.title, surface) : await $.ui.copy({ text: `cd ${quote(treeDir)}\n\n${text}`, surface }).then(c => (c.isCopied ? 'copied' as const : c.reason))
    if (how !== 'cmux' && how !== 'copied') {
      await update($, threadMeta, m => ({ ...m, note: `⇱ worktree 已經開在 ${treeDir}（分支 ${branch}），但新的 session 沒有開成也沒有複製成功：${how}` }))
      return
    }
    await editThread($, thread.id, t => ({ ...t, movedAt: new Date().toISOString() }))
    const marked = await markElsewhere($, thread).catch(() => 0)
    void tellPeers($, thread, '移出').catch(() => undefined)
    logUsage($, 'threads.moved', '', { opened: how, marked, isNamed: !isFallback, isRenamed: branch !== `thread/${slug}`, docs: docs.length, found: found.length })
    await update($, threadMeta, m => ({ ...m, note: `⇱ 「${thread.title}」移到 worktree ${treeDir}，分支 ${branch}${isFallback ? '（Haiku 沒有給出能用的名稱，改用主線 id）' : ''}${docs.length ? `；帶了 ${docs.length} 份相關文件：${docs.map(fileName).join('、')}${found.length ? `（其中 ${found.map(fileName).join('、')} 是 Haiku 從這個專案的交接檔找到的）` : ''}` : ''}` }))
    $.ui.toast(isWritten ? movedText(how, marked) : '交接檔沒寫成功，改複製「切到 worktree 的指令和交接文字」，到新的 session 貼上就能接著談；這條已封存')
  } finally {
    moving.delete(thread.id)
  }
}

const trees = { at: 0, isBusy: false }

const checkTrees = async ($: EngineInterface, isForced = false) => {
  if (trees.isBusy || (!isForced && Date.now() - trees.at < 10000)) return
  const list = await read($, threads)
  const marks = await read($, threadMarks)
  const due = list.filter(t => t.worktree && (t.isDone || Object.keys(marks[t.id]?.done ?? {}).length))
  const held = await read($, treeStates)
  if (!due.length && !Object.keys(held).length) return
  trees.isBusy = true
  trees.at = Date.now()
  try {
    const states: Record<string, TreeState> = {}
    for (const t of due) {
      const w = t.worktree!
      const r = await $.process.run([...TREE_STATE, w.root, w.dir, w.branch, w.base], { timeoutMs: 5000 }).catch(() => undefined)
      const state = r?.exitCode === 0 ? parseTreeState(r.stdout) : undefined
      if (state) states[t.id] = state
    }
    if (JSON.stringify(held) !== JSON.stringify(states)) await update($, treeStates, () => states)
  } finally {
    trees.isBusy = false
  }
}

const resumeThread = async ($: EngineInterface, thread: Thread, surface: RenderSurface) => {
  const box = await $.prompt.read()
  const text = box.text.trim() ? `${box.text}\n\n${resumeText(thread)}` : resumeText(thread)
  const filled = await $.prompt.fill({ text, mode: 'replace' })
  if (filled.isFilled) {
    await update($, currentThread, () => thread.id)
    await saveThreads($)
    return
  }
  const copied = await $.ui.copy({ text: resumeText(thread), surface })
  $.ui.toast(copied.isCopied ? '輸入框現在不能貼，已經複製起來，貼上就好' : '輸入框不能貼，也沒有複製成功')
}

// ya-panes：只留 Decide、Prompt、Outputs；Handoff、History、Threads 固定關掉，設定也拿掉了（2026-12-15）
export const tabsOf = (options: Record<string, unknown>) => ({
  handoff: false,
  history: false,
  outputs: options.outputsTab !== false,
  decide: options.decideTab !== false,
  threads: false,
  prompt: options.promptTab !== false,
  autoSend: options.decideAutoSend !== false,
  reviewModel: (String(options.reviewModel ?? '').trim().toLowerCase() === 'opus' ? 'opus' : 'sonnet') as ReviewModel,
})

const PANES = [
  { tab: 'outputs', id: ARTIFACTS, title: ARTIFACTS_TITLE },
  { tab: 'decide', id: DECIDE, title: DECIDE_TITLE },
  { tab: 'prompt', id: PROMPT, title: PROMPT_TITLE },
] as const

let isStarted = false

export const WEB_PORT = 47321

const startTabs = async ($: EngineInterface, tabs: ReturnType<typeof tabsOf>) => {
  isStarted = true
  await $.command.register({ name: 'ya-panes', description: 'Open the panes: Decide, Prompt and Outputs', argumentHint: '[decide|prompt|outputs]' })
  if (tabs.handoff) void $.ui.open({ id: PANE, title: TITLE })
  if (tabs.history) void $.ui.open({ id: HISTORY, title: HISTORY_TITLE })
  if (tabs.outputs) void $.ui.open({ id: ARTIFACTS, title: ARTIFACTS_TITLE })
  if (tabs.decide) void $.ui.open({ id: DECIDE, title: DECIDE_TITLE })
  if (tabs.threads) void $.ui.open({ id: THREADS, title: THREADS_TITLE })
  if (tabs.prompt) void $.ui.open({ id: PROMPT, title: PROMPT_TITLE })
  if (tabs.decide) void loadPast($).catch(() => undefined)
  if (tabs.history || tabs.outputs) void refresh($).catch(() => undefined)
}

export const register: Register = (on, options) => {
  const tabs = tabsOf(options)
  settings.isAutoSend = tabs.autoSend
  settings.reviewModel = tabs.reviewModel
  settings.isThreads = tabs.threads
  settings.isUsageLog = options.usageLog === true
  const reads = tabs.history || tabs.outputs

  on('session.start', async ($, e, next) => {
    void unstick($).catch(() => undefined)
    await startTabs($, tabs)
    return next(e)
  })

  on('session.receive', async ($, e, next) => {
    const found = tabs.threads && e.origin.kind === 'peer' ? SYNC_MARK.exec(e.text) : null
    if (!found) return next(e)
    void pullShared($, true).then(() => { $.ui.toast(e.text.replace(SYNC_MARK, '').trim() || '另一個 session 的主線有變動') }).catch(() => undefined)
    return { consumed: 'muted' }
  })

  on('command.run', { command: 'ya-panes' }, async ($, e) => {
    const asked = e.args.trim().toLowerCase()
    const all = PANES.filter(p => tabs[p.tab])
    const picked = asked ? all.filter(p => p.tab === asked) : all
    if (!picked.length) return { text: asked ? `No pane named ${asked}. Use handoff, history, outputs, decide, threads, prompt or web${all.length < PANES.length ? ', of those turned on in /config' : ''}.` : 'Every pane is turned off in /config.' }
    const placed = await Promise.all(picked.map(p => $.ui.open({ id: p.id, title: p.title, ...(asked ? { focus: true as const } : {}) })))
    if (picked.some(p => p.tab === 'history' || p.tab === 'outputs')) void refresh($).catch(() => undefined)
    const names = picked.map(p => p.title).join(', ')
    const waiting = [...new Set(placed.flatMap(r => (r.isPlaced ? [] : [r.reason])))].join('; ')
    return { text: placed.every(r => r.isPlaced) ? `Opened ${names}.` : `${names} not shown yet: ${waiting || 'the window is too narrow'}.` }
  })

  on('turn.start', async ($, e, next) => {
    if (!isStarted) void startTabs($, tabs).catch(() => undefined)
    if (tabs.threads) void pullShared($, true).catch(() => undefined)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (!isStarted) void startTabs($, tabs).catch(() => undefined)
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (!isStarted) await startTabs($, tabs).catch(() => undefined)
    if (tabs.decide) {
      if (usage.filled) logUsage($, 'decide.edited', (await read($, round))?.id ?? '', { changed: changedShare(usage.filled, e.text), chars: e.text.length })
      usage.filled = ''
      const last = await read($, lastAsk)
      if ((await read($, decideBusy)) === 'reading' && last) logUsage($, 'decide.archived', last.id, { answered: 0, total: 0, isEarly: true })
      void archiveRound($).catch(() => undefined)
    }
    if (tabs.prompt && e.text.trim()) void update($, promptReviews, () => null).catch(() => undefined)
    const mark = tabs.threads ? readMark(e.text) : undefined
    if (mark) await adoptThread($, mark).catch(() => undefined)
    const done = await next(e)
    if (reads) void $.clock.sleep(1500).then(() => refresh($)).catch(() => undefined)
    return done
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (tabs.decide && !e.agentId && !e.isAborted && e.answer.trim()) void askQuestions($, e.turnId, e.answer).catch(() => undefined)
    if (tabs.threads && !e.agentId && !e.isAborted && e.answer.trim()) void trackThreads($, e.answer, e.turnId).catch(() => undefined)
    else if (tabs.threads && !e.agentId) void pullShared($, true).catch(() => undefined)
    // ya-panes：History 窗格關著，但 Prompt 檢查要讀之前每則提示的摘要，所以 Prompt 開著時也在每則回覆結束後做摘要（2026-12-16）
    if ((tabs.history || tabs.prompt) && !e.agentId && !e.isAborted) void $.clock.sleep(1500).then(() => summarizeLastTurn($)).catch(() => undefined)
    return done
  })

  on('ui.render', { component: 'Pane', requestId: THREADS }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    void loadThreads($).catch(() => undefined)
    void refreshAlso($).catch(() => undefined)
    void pullShared($).catch(() => undefined)
    void checkTrees($).catch(() => undefined)
    const list = await read($, threads)
    const current = await read($, currentThread)
    const leftTrees = await read($, treeStates)
    const isBusy = await read($, threadBusy)
    const unfolded = new Set(await read($, openThreads))
    const left = openCount(list)
    const live = list.filter(t => !isArchived(t))
    const shelved = list.filter(isArchived)
    const { earlier: before, note, also, elsewhere } = await read($, threadMeta)
    const marks = await read($, threadMarks)
    const me = sharing.me
    const conflictLine = (thread: Thread, itemId: string) => {
      const m = marks[thread.id]
      if (!m) return null
      const ask = m.asks.find(a => a.item === itemId)
      if (ask) return <Box paddingLeft={2}><Text color="warning" wrap="wrap">⚠ 衝突，等你在 Decide 分頁決定：{ask.why}</Text></Box>
      const c = m.conflicts.find(x => x.item === itemId)
      if (c) return (
        <Box flexDirection="column" paddingLeft={2}>
          <Text color="warning">⚠ 衝突，Claude 處理中</Text>
          {c.ops.map((op, k) => <Text key={`thread-conflict-${thread.id}-${itemId}-${k}`} color="warning" dimColor wrap="wrap">{k ? 'b' : 'a'}. {outcomeOfOp(op).label} · {op.session === me ? '這個 session' : op.session.slice(0, 8)} · {stampOf(op.at)}</Text>)}
        </Box>
      )
      const r = [...m.resolved].reverse().find(x => x.item === itemId && !x.isMine)
      if (r) return (
        <Box flexDirection="row" gap={2} flexWrap="wrap" paddingLeft={2}>
          <Text color="suggestion" dimColor wrap="wrap">Claude 解衝突：{r.why}</Text>
          <Button key={`thread-unresolve-${thread.id}-${itemId}`} plain dimColor onPress={() => { void reaskConflict($, thread, itemId).catch(() => undefined) }}>↺ 改回去，我自己選</Button>
        </Box>
      )
      return null
    }
    const doneElsewhere = (t: Thread) => Object.entries(marks[t.id]?.done ?? {}).filter(([s, at]) => !unfolded.has(`kept:${t.id}:${s}:${at}`))
    const earlierRow = (b: Earlier, isOther = false) => (
      <Box key={`earlier-${isOther ? 'other-' : ''}${b.session}`} flexDirection="column" paddingLeft={2}>
        <Text dimColor>{stampOf(b.at) || b.session.slice(0, 8)} 的 session{b.isLive ? '（還開著，帶進來會複製一份，那邊不動）' : ''}</Text>
        {(isOther ? b.others ?? [] : b.threads).map(t => (
          <Box key={`earlier-${isOther ? 'other-' : ''}${b.session}-${t.id}`} flexDirection="row" gap={1}>
            <Button key={`thread-take-${isOther ? 'other-' : ''}${b.session}-${t.id}`} plain dimColor onPress={() => { void takeEarlier($, b.session, t.id, b.isLive).catch(() => undefined) }}>⤵ 帶進來</Button>
            <Box flexShrink={1}>
            <Text wrap="wrap"><Text color="planMode">○ {t.title}</Text><Text color="warning">（{[openOf(t).length ? `${openOf(t).length} 件沒談完` : '', laterOf(t).length ? `📌 ${laterOf(t).length} 件之後再做` : ''].filter(Boolean).join('、')}）</Text>{isOther ? <Text dimColor> 分支 {otherBranchesOf(t).join('、')}</Text> : null}</Text>
            </Box>
          </Box>
        ))}
      </Box>
    )
    const beforeCount = before.reduce((n, b) => n + b.threads.length, 0)
    const otherCount = before.reduce((n, b) => n + (b.others ?? []).length, 0)
    const gatherCount = before.reduce((n, b) => n + gatherableOf(b).length, 0)
    const here = before.filter(b => b.threads.length)
    const others = before.filter(b => (b.others ?? []).length)
    const flip = (id: string) => () => { void update($, openThreads, ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])).catch(() => undefined) }
    const guide = (stem: string, key: string, body: RenderElement) => (
      <Box key={key} flexDirection="row">
        <Text color="subtle">{stem}</Text>
        <Box flexDirection="column" flexGrow={1}>{body}</Box>
      </Box>
    )
    const settledRows = (thread: Thread, stem: string) => SOURCES.flatMap(([from, label]) => {
      const rows = thread.items.map((item, i) => ({ item, i })).filter(x => x.item.isDone && x.item.from === from)
      return rows.length ? [guide(stem, `thread-done-group-${thread.id}-${from || 'other'}`, <Text dimColor>{label}（{rows.length}）</Text>), ...settledOf(thread, rows, `${stem}  `)] : []
    })
    const settledOf = (thread: Thread, rows: { item: Thread['items'][number]; i: number }[], stem: string) =>
      rows.map(({ item, i }) =>
        guide(stem, `thread-done-row-${thread.id}-${i}`, (
          <Box flexDirection="column">
            <Button key={`thread-item-${thread.id}-${i}`} plain onPress={() => { if (item.from === 'review') logUsage($, 'threads.reopened', '', { from: 'review', isMoot: item.answer.startsWith('不用解了') }); void editThread($, thread.id, flipItem(item.id)).catch(() => undefined) }}>
              <Text color="success">☑</Text> <Text dimColor wrap="wrap">{item.text}</Text>
            </Button>
            {settledText(item, me) ? <Box paddingLeft={2}><Text color="success" dimColor wrap="wrap">{settledText(item, me)}</Text></Box> : null}
            {conflictLine(thread, item.id)}
          </Box>
        )))
    const threadBody = (thread: Thread, stem: string, isLive: boolean) => {
      const done = doneOf(thread)
      const shelfKey = `shelf:${thread.id}`
      return [
        ...thread.items.map((item, i) => ({ item, i })).filter(x => !x.item.isDone && !x.item.later).map(({ item, i }) => guide(stem, `thread-open-${thread.id}-${i}`, (
          <Box flexDirection="column">
            <Button key={`thread-item-${thread.id}-${i}`} plain onPress={flip(`menu:${thread.id}:${item.id}`)}>
              <Text color="warning">☐</Text> <Text wrap="wrap">{item.text}</Text>
            </Button>
            {unfolded.has(`menu:${thread.id}:${item.id}`) ? (
              <Box flexDirection="row" gap={2} paddingLeft={2}>
                <Button key={`thread-tick-${thread.id}-${i}`} plain onPress={() => { void editThread($, thread.id, flipItem(item.id)).then(() => flip(`menu:${thread.id}:${item.id}`)()).catch(() => undefined) }}><Text color="success">☑ 談完了</Text></Button>
                {thread.movedAt ? null : <Button key={`thread-pin-${thread.id}-${item.id}`} plain onPress={() => { flip(`menu:${thread.id}:${item.id}`)(); flip(`later:${thread.id}:${item.id}`)() }}><Text color="suggestion">📌 之後再做</Text></Button>}
                <Button key={`thread-menu-cancel-${thread.id}-${i}`} plain dimColor onPress={flip(`menu:${thread.id}:${item.id}`)}>取消</Button>
              </Box>
            ) : null}
            {unfolded.has(`later:${thread.id}:${item.id}`) ? (
              <Input
                key={`thread-later-${thread.id}-${item.id}`}
                label="  📌 什麼時候做？"
                placeholder="例如：下次跟上游同步時（可以空著），Enter 存"
                submitLabel="存"
                onSubmit={value => { void editThread($, thread.id, withLater(item.id, value, new Date().toISOString())).then(() => flip(`later:${thread.id}:${item.id}`)()).catch(() => undefined) }}
              />
            ) : null}
            {conflictLine(thread, item.id)}
          </Box>
        ))),
        ...((thread.docs ?? []).length ? [guide(stem, `thread-docs-${thread.id}`, (
          <Box flexDirection="row" gap={1} flexWrap="wrap">
            <Text dimColor>📄 相關文件：</Text>
            {(thread.docs ?? []).map((doc, k) => (
              <Box key={`thread-doc-row-${thread.id}-${k}`} flexDirection="row">
                <Button key={`thread-doc-${thread.id}-${k}`} plain onPress={() => { void openUrl($, doc).catch(() => undefined) }}><Text color="suggestion">{fileName(doc)}</Text></Button>
                {isLive ? <Button key={`thread-undoc-${thread.id}-${k}`} plain dimColor onPress={() => { void editThread($, thread.id, withoutDoc(doc)).catch(() => undefined) }}>✕</Button> : null}
              </Box>
            ))}
          </Box>
        ))] : []),
        ...(done.length ? [guide(stem, `thread-shelf-${thread.id}`, (
          <Button key={`thread-shelf-${thread.id}`} plain dimColor onPress={flip(shelfKey)}>{unfolded.has(shelfKey) ? '▾' : '▸'} 已封存 {done.length} 件</Button>
        ))] : []),
        ...(done.length && unfolded.has(shelfKey) ? settledRows(thread, `${stem}  `) : []),
        ...(laterOf(thread).length ? [guide(stem, `thread-later-shelf-${thread.id}`, (
          <Button key={`thread-later-shelf-${thread.id}`} plain dimColor onPress={flip(`later-shelf:${thread.id}`)}>{unfolded.has(`later-shelf:${thread.id}`) ? '▾' : '▸'} 📌 之後再做 {laterOf(thread).length} 件</Button>
        ))] : []),
        ...(unfolded.has(`later-shelf:${thread.id}`) ? laterOf(thread).map(item => guide(`${stem}  `, `thread-later-row-${thread.id}-${item.id}`, (
          <Box flexDirection="column">
            <Box flexDirection="row" gap={2}>
              <Box flexShrink={1}>
                <Button key={`thread-later-item-${thread.id}-${item.id}`} plain onPress={() => { void editThread($, thread.id, flipItem(item.id)).catch(() => undefined) }}>
                  <Text color="suggestion">☐</Text> <Text wrap="wrap">{item.text}</Text>
                </Button>
              </Box>
              <Button key={`thread-unlater-${thread.id}-${item.id}`} plain dimColor onPress={() => { void editThread($, thread.id, withoutLater(item.id)).catch(() => undefined) }}>↩ 現在就談</Button>
            </Box>
            {item.later?.when ? <Box paddingLeft={2}><Text color="suggestion" dimColor wrap="wrap">時候：{item.later.when}</Text></Box> : null}
            {conflictLine(thread, item.id)}
          </Box>
        ))) : []),
        ...(isLive && !thread.isDone && doneElsewhere(thread).length ? [guide(stem, `thread-done-elsewhere-${thread.id}`, (
          <Box flexDirection="row" gap={2} flexWrap="wrap">
            <Text color="success" wrap="wrap">✓ 另一個 session（{doneElsewhere(thread)[0]![0].slice(0, 8)}）在 {stampOf(doneElsewhere(thread)[0]![1])} 談完了這條</Text>
            <Button key={`thread-fold-${thread.id}`} plain dimColor onPress={() => { void editThread($, thread.id, t => ({ ...t, isDone: true })).catch(() => undefined) }}>✓ 這裡也收起來</Button>
            <Button key={`thread-keep-${thread.id}`} plain dimColor onPress={() => { for (const [s, at] of doneElsewhere(thread)) flip(`kept:${thread.id}:${s}:${at}`)() }}>↩ 這裡繼續談</Button>
          </Box>
        ))] : []),
        guide(stem, `thread-acts-${thread.id}`, (
          <Box flexDirection="row" gap={2} flexWrap="wrap">
            {isLive ? <Button key={`thread-resume-${thread.id}`} plain dimColor onPress={() => { void resumeThread($, thread, e.surface).catch(() => undefined) }}>↩ 接著談</Button> : null}
            {thread.movedAt ? null : <Button key={`thread-done-${thread.id}`} plain dimColor onPress={() => { void editThread($, thread.id, t => ({ ...t, isDone: !t.isDone })).then(() => (thread.isDone ? 0 : tellPeers($, thread, '談完'))).then(() => settleHandoff($, thread.id)).then(() => checkTrees($, true)).catch(() => undefined) }}>{thread.isDone ? '↺ 還沒談完' : '✓ 談完了'}</Button>}
            {isLive && !thread.split ? <Button key={`thread-split-${thread.id}`} plain dimColor onPress={() => { void reviewSplit($, thread.id, '', true).catch(() => undefined) }}>{splitting.has(thread.id) ? '🔎 判斷中…' : '🔎 該不該另開？'}</Button> : null}
            {isLive && thread.split ? <Button key={`thread-move-${thread.id}`} plain dimColor onPress={() => { void moveThread($, thread, e.surface).catch(() => undefined) }}>{moving.has(thread.id) ? '⇱ 移出中…' : '⇱ 移到新 session'}</Button> : null}
            {thread.movedAt ? <Button key={`thread-back-${thread.id}`} plain dimColor onPress={() => { void editThread($, thread.id, t => ({ ...t, movedAt: '' })).catch(() => undefined) }}>↺ 拿回這裡</Button> : null}
          </Box>
        )),
      ]
    }
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={2}>
          <Text color="claude" bold>🧵 主線{list.length ? ` · ${left} 條還沒談完` : ''}</Text>
          {isBusy ? <Text color="inactive">更新中…</Text> : null}
          {left ? <Button key="thread-review" plain dimColor onPress={() => { void reviewThreads($, '', true).catch(() => undefined) }}>🔎 現在檢查</Button> : null}
          {list.length ? <Button key="thread-fold-all" plain dimColor onPress={() => { void update($, openThreads, () => []).catch(() => undefined) }}>▸ 全部收起來</Button> : null}
        </Box>
        {note ? <Text color="suggestion" wrap="wrap">{note}</Text> : null}
        {list.filter(t => t.worktree && isTreeLeft(leftTrees[t.id])).map(t => {
          const steps = treeSteps(t.worktree!, leftTrees[t.id]!)
          return (
            <Box key={`thread-tree-${t.id}`} flexDirection="column" marginTop={1}>
              <Text color="warning" wrap="wrap">🌿「{t.title}」談完了，它的 worktree 還沒收：</Text>
              {steps.map((step, k) => (
                <Box key={`thread-tree-${t.id}-${k}`} flexDirection="column" paddingLeft={2}>
                  <Text wrap="wrap">{k + 1}. {step.text}</Text>
                  <Text dimColor wrap="wrap">   {step.command}</Text>
                </Box>
              ))}
              <Box paddingLeft={2}>
                <Button key={`thread-tree-copy-${t.id}`} plain dimColor onPress={() => { void $.ui.copy({ text: steps.map(x => x.command).join('\n'), surface: e.surface }).then(c => $.ui.toast(c.isCopied ? '已複製指令，照順序貼到終端機執行' : '沒有複製成功')).catch(() => undefined) }}>📋 複製指令</Button>
              </Box>
            </Box>
          )
        })}
        {!list.length && <Text dimColor wrap="wrap">每則回覆結束後，這裡會記下現在在談哪一條、底下分出哪些支線，以及每條還有哪些事沒談完。Decide 分頁送出的決定也會勾到對應的那一件。</Text>}
        {treeOf(live).map(({ thread, depth, lead, stem }) => {
          const isShut = !unfolded.has(thread.id)
          const isCurrent = thread.id === current
          const open = openOf(thread).length
          return (
            <Box key={`thread-${thread.id}`} flexDirection="column" marginTop={depth ? 0 : 1}>
              <Box flexDirection="row">
                <Text color="subtle">{lead}</Text>
                <Box flexDirection="column" flexGrow={1}>
                  <Button key={`thread-${thread.id}`} plain onPress={flip(thread.id)}>
                    <Text color="subtle">{isShut ? '▸' : '▾'}</Text> <Text color={isCurrent ? 'claude' : 'planMode'} bold={isCurrent}>{isCurrent ? '● ' : '○ '}{thread.title}</Text>
                    {open || laterOf(thread).length ? <Text color="warning">（{[open ? `${open} 件沒談完` : '', laterOf(thread).length ? `📌 ${laterOf(thread).length} 件` : ''].filter(Boolean).join('、')}）</Text> : null}
                    {thread.origin ? <Text color="suggestion" dimColor> {thread.origin}</Text> : null}
                    {isCurrent ? <Text dimColor> 現在在談</Text> : null}
                    {also[thread.id]?.length ? <Text color="suggestion"> 另一個 session 也在談</Text> : null}
                    {elsewhere[thread.id] || Object.keys(marks[thread.id]?.moved ?? {}).length ? <Text color="warning"> 已在另一個 session 移到新 session</Text> : null}
                    {doneElsewhere(thread).length ? <Text color="success"> 已在另一個 session 談完</Text> : null}
                  </Button>
                  {thread.split && !thread.movedAt && openOf(thread).length ? (
                    <Box flexDirection="row" gap={1}>
                      <Box flexShrink={1}><Text color="suggestion" wrap="wrap">⇱ 建議另開 session：{thread.split}</Text></Box>
                      <Button key={`thread-split-dismiss-${thread.id}`} plain dimColor onPress={() => { void editThread($, thread.id, t => ({ ...t, split: '' })).catch(() => undefined) }}>✕</Button>
                    </Box>
                  ) : null}
                </Box>
              </Box>
              {!isShut && threadBody(thread, stem, true)}
            </Box>
          )
        })}
        {beforeCount || otherCount ? (
          <Box flexDirection="column" marginTop={1}>
            <Box flexDirection="row" gap={2} flexWrap="wrap">
              <Button key="thread-earlier" plain dimColor onPress={flip('earlier')}>{unfolded.has('earlier') ? '▾' : '▸'} 📂 這個專案之前的 session 還沒談完的（{beforeCount} 條{otherCount ? `，另有其他分支 ${otherCount} 條` : ''}）</Button>
            </Box>
            {unfolded.has('earlier') && gatherCount ? <Box paddingLeft={2}><Button key="thread-gather" plain onPress={() => { void gatherEarlier($).catch(() => loadEarlier($)).catch(() => undefined) }}><Text color="suggestion">⤵ 全部帶進來，交給 Claude 整理</Text></Button></Box> : null}
            {unfolded.has('earlier') && here.slice(0, EARLIER_SHOWN).map(b => earlierRow(b))}
            {unfolded.has('earlier') && here.length > EARLIER_SHOWN ? (
              <Box flexDirection="column" paddingLeft={2}>
                <Button key="thread-earlier-more" plain dimColor onPress={flip('earlier-more')}>{unfolded.has('earlier-more') ? '▾' : '▸'} 更早的 {here.length - EARLIER_SHOWN} 個 session</Button>
                {unfolded.has('earlier-more') && here.slice(EARLIER_SHOWN).map(b => earlierRow(b))}
              </Box>
            ) : null}
            {unfolded.has('earlier') && otherCount ? (
              <Box flexDirection="column" paddingLeft={2}>
                <Button key="thread-earlier-other" plain dimColor onPress={flip('earlier-other')}>{unfolded.has('earlier-other') ? '▾' : '▸'} 其他分支（還沒合併，{otherCount} 條）</Button>
                {unfolded.has('earlier-other') && <Text dimColor wrap="wrap">  這些事是在還沒合回目前分支的分支上談的；「全部帶進來」不會帶它們，要的話個別按 ⤵ 帶進來。</Text>}
                {unfolded.has('earlier-other') && others.map(b => earlierRow(b, true))}
              </Box>
            ) : null}
          </Box>
        ) : null}
        {shelved.length ? (
          <Box flexDirection="column" marginTop={1}>
            <Button key="thread-archive" plain dimColor onPress={flip('archive')}>{unfolded.has('archive') ? '▾' : '▸'} 🗄 封存區（{shelved.length} 條）</Button>
            {unfolded.has('archive') && shelved.map(thread => (
              <Box key={`thread-${thread.id}`} flexDirection="column" paddingLeft={2}>
                <Button key={`thread-${thread.id}`} plain onPress={flip(thread.id)}>
                  <Text color="subtle">{unfolded.has(thread.id) ? '▾' : '▸'}</Text> <Text color="inactive">{thread.movedAt ? '⇱ ' : '✓ '}{thread.title}</Text>
                  <Text dimColor>{thread.movedAt ? ' 已移到新 session' : ' 談完了'}</Text>
                </Button>
                {unfolded.has(thread.id) && threadBody(thread, '   ', false)}
              </Box>
            ))}
          </Box>
        ) : null}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: DECIDE }, async ($, e) => {
    const { Box, Text, Button, Input, Markdown } = $.ui.resolve(e)
    const now = await read($, round)
    const busy = await read($, decideBusy)
    const past = await read($, pastRounds)
    const isPastOpen = await read($, pastOpen)
    const opened = new Set(await read($, openPast))
    const answered = now ? answeredOf(now) : 0
    const allThreads = await read($, threads)
    const lineTitles: Record<string, string> = Object.fromEntries(allThreads.map(t => [t.id, t.title]))
    const marked = await read($, threadMarks)
    const conflictAsks = allThreads.flatMap(t => (marked[t.id]?.asks ?? []).map((a, k) => ({ t, a, k })))
    const letter = (o: number) => String.fromCharCode(97 + o)
    const mark = (kind: string, isOn: boolean, o: number) => (kind === 'one' ? `${isOn ? '✓' : ' '}${letter(o)}.` : isOn ? '☑' : '☐')
    const unfoldedDays = new Set(await read($, openDays))
    const unfoldedGroups = new Set(await read($, openGroups))
    const bits = new Set(await read($, openBits))
    const flipGroup = (key: string) => () => { void update($, openGroups, list => (list.includes(key) ? list.filter(x => x !== key) : [...list.filter(x => !x.startsWith(key.slice(0, key.lastIndexOf(':') + 1))), key].slice(-200))).catch(() => undefined) }
    const notes: Record<string, RenderElement | undefined> = {}
    for (const bit of bits) {
      const [kind, id, by, q] = bit.split(':')
      const text = kind === 'note' && now && id === now.id && by === now.by ? now.related?.[`${by}:${q}`] : undefined
      if (!text) continue
      try {
        notes[bit] = await $.prismantis.markdown({ surface: e.surface, text, columns: Math.max(20, (e.props.bodyColumns ?? 40) - 14) })
      } catch {}
    }
    const noteBusyNow = await read($, noteBusy)
    const flipBit = (key: string) => () => { void update($, openBits, list => (list.includes(key) ? list.filter(x => x !== key) : [...list, key].slice(-200))).catch(() => undefined) }
    const dayKey = (day: string) => day.slice(0, 10).replace(/\//g, '-')
    const flipDay = (day: string) => () => { void update($, openDays, list => (list.includes(day) ? list.filter(x => x !== day) : [...list, day])).catch(() => undefined) }
    const flipPast = (id: string) => () => { void update($, openPast, list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])).catch(() => undefined) }
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={2}>
          <Text color="claude" bold>🗳 這一輪要決定的事</Text>
          {now && !busy ? <Button key="decide-reask" plain dimColor onPress={() => { void reaskQuestions($).catch(() => undefined) }}>🔄 重新整理題目</Button> : null}
        </Box>
        {conflictAsks.length ? (
          <Box flexDirection="column" marginTop={1}>
            <Text color="warning" bold>⚠ 主線衝突，要你決定（{conflictAsks.length}）</Text>
            {conflictAsks.map(({ t, a, k }) => (
              <Box key={`conflict-${t.id}-${k}`} flexDirection="column" paddingLeft={2} marginTop={1}>
                <Text bold wrap="wrap">「{t.items.find(i => i.id === a.item)?.text ?? a.item}」兩個 session 決定得不一樣<Text color="suggestion" dimColor> 🧵 {t.title}</Text></Text>
                <Text dimColor wrap="wrap">{a.why}</Text>
                {a.options.map((o, n) => <Button key={`conflict-pick-${t.id}-${k}-${n}`} plain onPress={() => { void pickConflict($, t.id, a, o).catch(() => undefined) }}>{'    '}{String.fromCharCode(97 + n)}. {o.label}</Button>)}
              </Box>
            ))}
          </Box>
        ) : null}
        {busy === 'reading' && (
          <Box flexDirection="row" gap={2}>
            <Text color="inactive">整理題目中…</Text>
            <Button key="decide-unstick" plain dimColor onPress={() => { void unstick($).catch(() => undefined) }}>⏳ 等太久就按這裡重新出題</Button>
          </Box>
        )}
        {!busy && !now && <Text dimColor wrap="wrap">Claude 下一則回覆結束後，需要你決定的事會整理在這裡。</Text>}
        {busy !== 'reading' && now && now.questions.length > 0 && <Text dimColor>{now.by === 'sonnet' ? 'Sonnet' : 'Haiku'} 出的題目 · {groupsOf(now.questions).length} 群 · {now.questions.length} 題</Text>}
        {busy !== 'reading' && now && groupsOf(now.questions).map((group, g) => {
          const groupKey = `${now.id}:${now.by}:${g}`
          const isShut = group.name !== '' && !unfoldedGroups.has(groupKey)
          return (
            <Box key={`g-${now.id}-${now.by}-${g}`} flexDirection="column" marginTop={1}>
              {group.name ? (
                <Button key={`group-${now.id}-${g}`} plain onPress={flipGroup(groupKey)}>
                  <Text color="subtle">{isShut ? '▸' : '▾'}</Text> <Text color="planMode" bold>{group.name}</Text><Text dimColor>（{group.at.length} 題）</Text>{lineTitles[group.thread] ? <Text color="suggestion" dimColor> 🧵 {lineTitles[group.thread]}</Text> : null}
                </Button>
              ) : null}
              {!isShut && (
                <Box flexDirection="column" paddingLeft={group.name ? 4 : 0}>
                  {group.context ? <Text dimColor wrap="wrap">共同脈絡：{group.context}</Text> : null}
                  {group.at.map(q => {
                    const question = now.questions[q]!
                    const quoteKey = `quote:${now.id}:${now.by}:${q}`
                    const trailKey = `trail:${now.id}:${now.by}:${q}`
                    const foldKey = `q:${now.id}:${now.by}:${q}`
                    const noteKey = `note:${now.id}:${now.by}:${q}`
                    const noteText = now.related?.[`${now.by}:${q}`]
                    const isFolded = !bits.has(foldKey)
                    return (
                      <Box key={`q-${now.id}-${now.by}-${q}`} flexDirection="column" marginTop={1}>
                        <Button key={`qfold-${now.id}-${q}`} plain onPress={flipBit(foldKey)}>
                          <Text color="subtle">{isFolded ? '▸' : '▾'}</Text> <Text bold wrap="wrap">{q + 1}. {question.text}</Text><Text dimColor>{question.kind === 'many' ? '（可複選）' : ''}{answersOf(now)[q] ? ' ✓' : ''}</Text>
                        </Button>
                        {!isFolded && (
                        <Box flexDirection="column" paddingLeft={2}>
                        <Box flexDirection="row" gap={2}>
                          <Button key={`note-open-${now.id}-${q}`} plain dimColor onPress={() => { void openNote($, q).catch(() => undefined) }}>{bits.has(noteKey) ? '▾' : '▸'} 📎 相關摘要</Button>
                          {question.quote ? <Button key={`quote-${now.id}-${q}`} plain dimColor onPress={() => { if (!bits.has(quoteKey)) logUsage($, 'decide.open', now.id, { q, what: 'quote' }); flipBit(quoteKey)() }}>{bits.has(quoteKey) ? '▾' : '▸'} 原文</Button> : null}
                          {question.trail ? <Button key={`trail-${now.id}-${q}`} plain dimColor onPress={() => { if (!bits.has(trailKey)) logUsage($, 'decide.open', now.id, { q, what: 'trail' }); flipBit(trailKey)() }}>{bits.has(trailKey) ? '▾' : '▸'} 前幾輪</Button> : null}
                        </Box>
                        <Box flexDirection="column" paddingLeft={2}>
                        {bits.has(noteKey) ? (
                          <Box flexDirection="column" borderStyle="round" borderColor="claude" paddingX={1}>
                            <Text color="claude" bold>📎 相關摘要</Text>
                            {noteText ? (notes[noteKey] ?? <Markdown key={`note-text-${now.id}-${q}`} text={noteText} />) : <Text color="inactive">{noteBusyNow ? '整理中…' : '還沒有內容，收起來再按一次試試'}</Text>}
                          </Box>
                        ) : null}
                        {question.quote && bits.has(quoteKey) ? <Box paddingLeft={4}><Text color="suggestion" wrap="wrap">「{question.quote}」</Text></Box> : null}
                        {question.trail && bits.has(trailKey) ? <Box paddingLeft={4}><Text color="suggestion" wrap="wrap">{question.trail}</Text></Box> : null}
                        {question.options.map((option, o) => {
                          const isOn = (now.picked[q] ?? []).includes(o)
                          const detail = question.details?.[o]
                          return (
                            <Box key={`opt-${now.id}-${q}-${o}`} flexDirection="column">
                              <Button key={`pick-${now.id}-${q}-${o}`} plain onPress={() => { void pick($, q, o).catch(() => undefined) }}>
                                <Text color={isOn ? 'success' : 'subtle'}>{mark(question.kind, isOn, o)}</Text> <Text bold={isOn}>{question.best === o ? '✨ ' : ''}{option}</Text>
                              </Button>
                              {detail && (detail.about || detail.good || detail.bad) ? (
                                <Box flexDirection="column" paddingLeft={4}>
                                  {detail.about ? <Text dimColor wrap="wrap">{detail.about}</Text> : null}
                                  {detail.good ? <Text color="success" dimColor wrap="wrap">😃 {detail.good}</Text> : null}
                                  {detail.bad ? <Text color="warning" dimColor wrap="wrap">😖 {detail.bad}</Text> : null}
                                </Box>
                              ) : null}
                            </Box>
                          )
                        })}
                        <Button key={`skip-${now.id}-${q}`} plain onPress={() => { void skip($, q).catch(() => undefined) }}>
                          <Text color={isSkipped(now, q) ? 'warning' : 'subtle'}>{question.kind === 'one' ? mark('one', isSkipped(now, q), question.options.length) : isSkipped(now, q) ? '●' : '○'}</Text> <Text bold={isSkipped(now, q)} dimColor={!isSkipped(now, q)}>先不決定</Text>
                        </Button>
                        <Input
                          key={`note-${now.id}-${q}`}
                          label="📝"
                          placeholder="自己寫，打了就會一起附上"
                          value={noteOf(now, q)}
                          submitLabel=""
                          rows={2}
                          onInput={value => { keepTyped(now.id, q, value); void saveNotes($).catch(() => undefined) }}
                          onSubmit={value => { keepTyped(now.id, q, value); void saveNotes($).catch(() => undefined) }}
                        />
                        {noteOf(now, q) ? <Box paddingLeft={3}><Text color="success" dimColor wrap="wrap">你寫的：{noteOf(now, q)}</Text></Box> : null}
                        </Box>
                        </Box>
                        )}
                      </Box>
                    )
                  })}
                </Box>
              )}
            </Box>
          )
        })}
        {now && now.questions.length > 0 && busy !== 'reading' && (
          <Box flexDirection="column" marginTop={1}>
            {busy === 'writing'
              ? <Text color="inactive">檢查矛盾並彙整中…</Text>
              : <Button key="decide-compose" {...(answered > 0 ? {} : { plain: true as const, dimColor: true })} onPress={() => { void composeReply($, e.surface).catch(() => undefined) }}>{answered > 0 ? `✍️ 交給 Claude 彙整並${settings.isAutoSend ? '送出' : '貼到輸入框'}（已答 ${answered}／${now.questions.length} 題）` : '✍️ 點選項或自己寫，再按這裡彙整'}</Button>}
            {(now.conflicts ?? []).length > 0 ? (
              <Box flexDirection="column" marginTop={1}>
                <Text color="warning" bold wrap="wrap">⚠ 這些決定互相矛盾，先沒有送出：</Text>
                {now.conflicts.map((line, i) => <Text key={`conflict-${i}`} color="warning" wrap="wrap">{'    '}• {line}</Text>)}
                <Text dimColor wrap="wrap">要改就重新點選項再按彙整；確定以這一輪為準就按下面這顆。</Text>
                <Button key="decide-anyway" onPress={() => { void sendAnyway($, e.surface).catch(() => undefined) }}>✅ 以這一輪為準，照下面的內容{settings.isAutoSend ? '送出' : '貼到輸入框'}</Button>
              </Box>
            ) : null}
            {now.reply ? (
              <Box flexDirection="column" marginTop={1}>
                <Button key="decide-copy" plain dimColor onPress={async () => { const done = await $.ui.copy({ text: now.reply, surface: e.surface }); $.ui.toast(done.isCopied ? '已複製' : `沒有複製成功：${done.reason}`) }}>📋 複製彙整好的回覆</Button>
                {(now.conflicts ?? []).length > 0 ? <Text color="success" wrap="wrap">{now.reply}</Text> : null}
              </Box>
            ) : null}
          </Box>
        )}
        {now && busy !== 'reading' && (
          <Box flexDirection="column" marginTop={1}>
            <Box flexDirection="row" gap={2}>
              {busy === 'alt'
                ? <Text color="inactive">{now.by === 'sonnet' ? 'Haiku' : 'Sonnet'} 出題中…</Text>
                : <Button key="decide-alt" plain dimColor onPress={() => { void askAlt($).catch(() => undefined) }}>🅱 用 {now.by === 'sonnet' ? 'Haiku' : 'Sonnet'} 再出一次，上下對照</Button>}
              <Button key="decide-copy-ab" plain dimColor onPress={async () => { const done = await $.ui.copy({ text: abText(now, await $.session.id()), surface: e.surface }); $.ui.toast(done.isCopied ? '已複製 A/B 對照（含 session ID 和原始回覆），貼回要修改的 session 就好' : `沒有複製成功：${done.reason}`) }}>📋 複製對照</Button>
            </Box>
            {now.alt ? (
              <Box flexDirection="column" marginTop={1}>
                <Box flexDirection="row" gap={2}>
                  <Text color="claude" bold>{now.by === 'sonnet' ? 'Haiku' : 'Sonnet'} 出的題目（{now.alt.length} 題，對照用）</Text>
                  {now.alt.length > 0 ? <Button key="decide-use-alt" plain dimColor onPress={() => { logUsage($, 'decide.swap', now.id, { to: now.by === 'sonnet' ? 'haiku' : 'sonnet' }); void setRound($, held => (held ? useAlt(held) : held)).catch(() => undefined) }}>⇅ 改用這一組作答</Button> : null}
                </Box>
                {now.alt.length === 0 && <Text dimColor wrap="wrap">這個模型認為沒有需要你決定的事。</Text>}
                {now.alt.map((question, q) => (
                  <Box key={`alt-${now.id}-${q}`} flexDirection="column">
                    <Text wrap="wrap">{q + 1}. {question.group ? `［${question.group}］` : ''}{question.text}<Text dimColor>{question.kind === 'many' ? '（可複選）' : ''}</Text></Text>
                    <Text dimColor wrap="wrap">{'    '}{question.options.map((option, o) => (question.best === o ? `✨ ${option}` : option)).join(' ／ ')}</Text>
                  </Box>
                ))}
              </Box>
            ) : null}
          </Box>
        )}
        <Box flexDirection="column" marginTop={1}>
          <Button key="decide-past" plain onPress={() => { void update($, pastOpen, was => !was).catch(() => undefined) }}>
            <Text color="subtle">{isPastOpen ? '▾' : '▸'}</Text> <Text color="claude" bold underline>🗂 歷史選項（{past.length}）</Text>
          </Button>
          {isPastOpen && past.length === 0 && <Text dimColor wrap="wrap">送出提問後，那一輪的題目和你的選擇會收在這裡。</Text>}
          {isPastOpen && (
            <Box flexDirection="column" paddingLeft={4}>
              {groupByDay(past).map(group => (
                <Box key={`past-day-${group.day}`} flexDirection="column" marginTop={1}>
                  <Button key={`past-day-${dayKey(group.day)}`} plain onPress={flipDay(group.day)}>
                    <Text color="subtle">{unfoldedDays.has(group.day) ? '▾' : '▸'}</Text> <Text color="planMode" bold>{group.day}</Text><Text dimColor>（{group.items.length} 輪）</Text>
                  </Button>
                  {unfoldedDays.has(group.day) && (
                    <Box flexDirection="column" paddingLeft={4}>
                      {group.items.map(old => (
                        <Box key={`past-${old.id}`} flexDirection="column">
                          <Button key={`past-toggle-${old.id}`} plain onPress={flipPast(old.id)}>
                            <Text color="subtle">{opened.has(old.id) ? '▾' : '▸'}</Text> <Text color="suggestion">{clockOf(old.at)}</Text> {old.questions[0]!.text.slice(0, 30)}<Text dimColor>（{answeredOf(old)}／{old.questions.length} 題）</Text>
                          </Button>
                          {opened.has(old.id) && (
                            <Box flexDirection="column" paddingLeft={4}>
                              <Button key={`past-copy-${old.id}`} plain dimColor onPress={async () => { const done = await $.ui.copy({ text: abText(old, await $.session.id()), surface: e.surface }); $.ui.toast(done.isCopied ? '已複製這一輪的原始回覆和題目（含 session ID）' : `沒有複製成功：${done.reason}`) }}>📋 複製原始回覆和題目</Button>
                              {old.questions.map((question, q) => (
                                <Box key={`past-${old.id}-${q}`} flexDirection="column">
                                  <Text wrap="wrap">{q + 1}. {question.text}</Text>
                                  <Box paddingLeft={4}>
                                    <Text color={answersOf(old)[q] ? 'success' : 'warning'} wrap="wrap">→ {answersOf(old)[q] || '沒選'}</Text>
                                  </Box>
                                </Box>
                              ))}
                              {old.reply ? <Box flexDirection="column" marginTop={1}><Text color="merged" bold>送出的彙整：</Text><Text color="merged" wrap="wrap">{old.reply}</Text></Box> : null}
                            </Box>
                          )}
                        </Box>
                      ))}
                    </Box>
                  )}
                </Box>
              ))}
            </Box>
          )}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PROMPT }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const held = await read($, promptReviews)
    const busy = await read($, promptBusy)
    const review = held?.by[held.showing]
    const letter = (o: number) => String.fromCharCode(97 + o)
    const answered = review ? answeredCount(review) : 0
    const busyText = busy === 'rewrite' ? `${review ? MODEL_NAMES[review.model] : ''} 改寫中…` : busy.startsWith('review:') ? `${MODEL_NAMES[busy.slice(7) as ReviewModel]} 正在 review 輸入框的草稿…` : ''
    return (
      <Box flexDirection="column">
        <Text color="claude" bold>🔍 送出前先檢查提問</Text>
        <Text dimColor wrap="wrap">在主輸入框打好草稿，按「Review」。模型會找出 Claude 可能誤解的地方，有疑問的用選項問你，你選完再改寫，改好的版本會放回輸入框。</Text>
        <Box flexDirection="row" gap={2} marginTop={1}>
          {reviewOrder().filter(model => model === settings.reviewModel || held?.by[settings.reviewModel] || held?.by[model]).map(model => (
            <Button key={`prompt-review-${model}`} {...(busy || model !== settings.reviewModel ? { plain: true as const, dimColor: true } : {})} onPress={() => { void reviewDraft($, model).catch((err: unknown) => { $.ui.toast(`Prompt：review 出錯（${err instanceof Error ? err.message : String(err)}）`) }) }}>
              {held?.by[model] ? `${held.showing === model ? '●' : '○'} ${MODEL_NAMES[model]}` : model === settings.reviewModel ? `🔍 Review（${MODEL_NAMES[model]}）` : `🅱 用 ${MODEL_NAMES[model]} 對照`}
            </Button>
          ))}
        </Box>
        {held && Object.keys(held.by).length > 1 ? <Text dimColor>兩個模型都 review 過了，按上面的按鈕切換比較。</Text> : null}
        {busyText ? <Text color="inactive">{busyText}</Text> : null}
        {!held && !busy ? <Text dimColor wrap="wrap">檢查依據：Claude Code Best practices、《提問的智慧》、Prompt Engineering Guide 的 tips、Anthropic 的 prompt 教學（第 2 章 Being Clear and Direct）。</Text> : null}
        {review ? (
          <Box flexDirection="column" marginTop={1}>
            <Text dimColor>{MODEL_NAMES[review.model]} 檢查的結果 · {review.issues.length} 個問題 · {review.questions.length} 題</Text>
            <Box flexDirection="column" marginTop={1}>
              <Text color="planMode" bold>📝 你的草稿</Text>
              <Box paddingLeft={2}><Text color="suggestion" wrap="wrap">「{review.draft.length > 160 ? `${review.draft.slice(0, 160)}…` : review.draft}」</Text></Box>
              {review.verdict ? <Box paddingLeft={2}><Text dimColor wrap="wrap">總評：{review.verdict}</Text></Box> : null}
            </Box>
            <Box flexDirection="column" marginTop={1}>
              {review.issues.length ? (
                <Box flexDirection="column">
                  <Text color="warning" bold>⚠ 可能被誤解的地方（{review.issues.length}）</Text>
                  {review.issues.map((issue, n) => (
                    <Box key={`prompt-issue-${n}`} paddingLeft={2} flexDirection="row">
                      <Text color="warning">• </Text>
                      <Text wrap="wrap">{issue}</Text>
                    </Box>
                  ))}
                </Box>
              ) : <Text color="success" bold>✓ 沒有找到會被誤解的地方</Text>}
            </Box>
            {review.questions.length ? (
              <Box flexDirection="column" marginTop={1}>
                <Text color="planMode" bold>🗳 要你補充的事<Text dimColor>（{review.questions.length} 題）</Text></Text>
                {review.questions.map((question, q) => {
                  const isAnswered = (review.picked[q] ?? []).length > 0 || (review.notes[q] ?? '').trim() !== ''
                  return (
                    <Box key={`prompt-q-${review.model}-${q}`} flexDirection="column" marginTop={1} paddingLeft={2}>
                      <Text bold wrap="wrap">{`${q + 1}. ${question.text}${question.kind === 'many' ? '（可複選）' : ''}`}{isAnswered ? <Text color="success"> ✓</Text> : null}</Text>
                      <Box flexDirection="column" paddingLeft={3}>
                        {question.why ? <Text dimColor wrap="wrap">為什麼問：{question.why}</Text> : null}
                        {question.options.map((option, o) => {
                          const isOn = (review.picked[q] ?? []).includes(o)
                          return (
                            <Box key={`prompt-opt-${review.model}-${q}-${o}`} flexDirection="column">
                              <Button key={`prompt-pick-${review.model}-${q}-${o}`} plain onPress={() => { void changeReview($, review.model, now => pickOption(now, q, o)).catch(() => undefined) }}>
                                <Text color={isOn ? 'success' : 'subtle'}>{question.kind === 'one' ? `${isOn ? '✓' : ' '}${letter(o)}.` : isOn ? '☑' : '☐'}</Text> <Text bold={isOn}>{question.best === o ? '✨ ' : ''}{option.label}</Text>
                              </Button>
                              {option.about ? <Box paddingLeft={4}><Text dimColor wrap="wrap">{option.about}</Text></Box> : null}
                            </Box>
                          )
                        })}
                        <Input
                          key={`prompt-note-${review.model}-${q}`}
                          label="📝"
                          placeholder="自己寫，打了就會一起用來改寫"
                          value={review.notes[q] ?? ''}
                          submitLabel=""
                          rows={2}
                          onInput={value => { void changeReview($, review.model, now => withNote(now, q, value)).catch(() => undefined) }}
                          onSubmit={value => { void changeReview($, review.model, now => withNote(now, q, value)).catch(() => undefined) }}
                        />
                        {(review.notes[q] ?? '').trim() ? <Box paddingLeft={3}><Text color="success" dimColor wrap="wrap">你寫的：{review.notes[q]}</Text></Box> : null}
                      </Box>
                    </Box>
                  )
                })}
              </Box>
            ) : null}
            <Box flexDirection="column" marginTop={1}>
              {busy ? null : (
                <Button key="prompt-rewrite" onPress={() => { void rewriteDraft($, e.surface).catch((err: unknown) => { $.ui.toast(`Prompt：改寫出錯（${err instanceof Error ? err.message : String(err)}）`) }) }}>
                  ✍️ 用 {MODEL_NAMES[review.model]} 改寫並放回輸入框{review.questions.length ? `（已答 ${answered}／${review.questions.length} 題）` : ''}
                </Button>
              )}
              {!busy ? <Button key="prompt-again" plain dimColor onPress={() => { void reviewDraft($, review.model, true).catch((err: unknown) => { $.ui.toast(`Prompt：review 出錯（${err instanceof Error ? err.message : String(err)}）`) }) }}>🔄 用 {MODEL_NAMES[review.model]} 重新 review 輸入框現在的草稿</Button> : null}
            </Box>
            {review.rewrite ? (
              <Box flexDirection="column" marginTop={1} borderStyle="round" borderColor="success" paddingX={1}>
                <Text color="success" bold>✓ 上次放回輸入框的版本</Text>
                <Text wrap="wrap">{review.rewrite}</Text>
              </Box>
            ) : null}
          </Box>
        ) : null}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const copy = (which: Which) => async () => {
      const all = commands(await startDir($), await $.session.id())
      const done = await $.ui.copy({ text: all[which], surface: e.surface })
      $.ui.toast(done.isCopied ? '已複製' : `沒有複製成功：${done.reason}`)
    }
    return (
      <Box flexDirection="column" gap={1}>
        {ROWS.map(row => (
          <Box key={row.which} flexDirection="column">
            <Button key={`copy-${row.which}`} onPress={copy(row.which)}>{row.label}</Button>
            <Text dimColor wrap="wrap">{row.about}</Text>
          </Box>
        ))}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: HISTORY }, async ($, e) => {
    const { Box, Text, Button, Markdown } = $.ui.resolve(e)
    const list = await read($, prompts)
    const names = await read($, summaries)
    const done = await read($, works)
    const isOpen = new Set(await read($, opened))
    const isRecapOpen = await read($, recapOpen)
    const recapText = await read($, recap)
    let drawn: RenderElement | undefined
    if (isRecapOpen && recapText) {
      try {
        drawn = await $.prismantis.markdown({ surface: e.surface, text: recapText, columns: Math.max(20, (e.props.bodyColumns ?? 40) - 2) })
      } catch {}
    }
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={2}>
          <Button key="history-recap" plain onPress={() => { void toggleRecap($).catch(() => undefined) }}><Text color="claude" bold>{isRecapOpen ? '▾' : '▸'} 🧾 Session 摘要</Text></Button>
          <Button key="history-refresh" plain dimColor onPress={() => { void refresh($).catch(() => undefined) }}>🔄 重新整理</Button>
          {isRecapOpen && recapText ? <Button key="history-rewrite" plain dimColor onPress={() => { void writeRecap($).catch(() => undefined) }}>✍️ 重寫摘要</Button> : null}
        </Box>
        {isRecapOpen && (
          <Box paddingLeft={2} marginTop={1}>
            {recapText ? (drawn ?? <Markdown key="history-recap-text" text={recapText} />) : <Text color="inactive">整理中…</Text>}
          </Box>
        )}
        {list.length === 0 && <Text dimColor>讀取中…</Text>}
        {byDay(list).map(group => (
          <Box key={`day-${group.day}`} flexDirection="column" marginTop={1}>
            <Text color="claude" bold>{group.day}</Text>
            {group.items.map(p => (
              <Box key={`row-${p.uuid}`} flexDirection="column">
                <Button key={`prompt-${p.uuid}`} plain onPress={() => { void toggle($, p).catch(() => undefined) }}>
                  <Text color="suggestion">{clockOf(p.at)}</Text> <Text color="subtle">{isOpen.has(p.uuid) ? '▾' : '▸'}</Text> {names[p.uuid] ?? p.text.replace(/\s+/g, ' ').slice(0, 40)}
                </Button>
                {isOpen.has(p.uuid) && (
                  <Box paddingLeft={8}>
                    <Text color={done[p.uuid] ? 'success' : 'inactive'} wrap="wrap">{done[p.uuid] ?? '整理中…'}</Text>
                  </Box>
                )}
              </Box>
            ))}
          </Box>
        ))}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: ARTIFACTS }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const names = await read($, madeNames)
    // Each id here is a fold flipped from how it starts: open, except a project day older than the newest one.
    const flipped = new Set(await read($, closedSections))
    const isClosed = (id: string, startsClosed = false) => startsClosed !== flipped.has(id)
    const flip = (id: string) => () => { void update($, closedSections, list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])).catch(() => undefined) }
    const fold = (id: string, closed: boolean, title: string, color: 'claude' | 'warning', underline = false) => (
      <Button key={`toggle-${id}`} plain onPress={flip(id)}>
        <Text color="subtle">{closed ? '▸' : '▾'}</Text> <Text color={color} bold underline={underline}>{title}</Text>
      </Button>
    )
    const artifactLabel = (a: Made) => a.about.slice(0, 40) || a.url
    const days = (id: string, list: Made[], label: (a: Made) => string, olderClosed: boolean, indent: number, withPath = false) =>
      groupByDay(list).map((group, i) => {
        const dayId = `${id}:${group.day}`
        const closed = isClosed(dayId, olderClosed && i > 0)
        return (
          <Box key={`${id}-${group.day}`} flexDirection="column" marginTop={1} paddingLeft={indent}>
            {fold(dayId, closed, `${group.day}（${group.items.length}）`, 'warning')}
            {!closed && group.items.map(a => (
              <Box key={`${id}-row-${a.url}`} flexDirection="column">
                <Button key={`${id}-${a.url}`} plain onPress={() => { void openUrl($, a.url) }}>
                  {'  '}<Text color="suggestion">{clockOf(a.at)}</Text> <Text color="subtle">↗</Text> {names[a.url] ?? label(a)}
                </Button>
                {withPath && <Text dimColor wrap="truncate-start">{'        '}{a.url}</Text>}
              </Box>
            ))}
          </Box>
        )
      })
    const sections = [
      {
        id: 'artifacts-all', title: '🎨 Artifacts', label: artifactLabel, withPath: false,
        parts: [
          { id: 'artifacts-project', title: '此專案全部', list: await read($, projectMade), empty: '這個專案的 session 還沒有發布過 artifact。' },
          { id: 'artifacts', title: '此 session', list: await read($, made), empty: '這個 session 還沒有發布過 artifact。' },
        ],
      },
      {
        id: 'markdowns', title: '📝 Markdowns', label: (a: Made) => fileName(a.url), withPath: true,
        parts: [
          { id: 'markdowns-project', title: '此專案全部', list: await read($, projectMarkdowns), empty: '這個專案的 session 還沒有寫過 markdown 檔。' },
          { id: 'markdowns-session', title: '此 session', list: await read($, markdowns), empty: '這個 session 還沒有寫過 markdown 檔。' },
        ],
      },
      {
        id: 'pdfs', title: '📄 PDFs', label: (a: Made) => fileName(a.url), withPath: true,
        parts: [
          { id: 'pdfs-project', title: '此專案全部', list: await read($, projectPdfs), empty: '這個專案的 session 還沒有產生過 PDF。' },
          { id: 'pdfs-session', title: '此 session', list: await read($, pdfs), empty: '這個 session 還沒有產生過 PDF。' },
        ],
      },
    ]
    return (
      <Box flexDirection="column">
        <Button key="artifacts-refresh" plain dimColor onPress={() => { void refresh($).catch(() => undefined) }}>🔄 重新整理</Button>
        {sections.map(section => (
          <Box key={`section-${section.id}`} flexDirection="column" marginTop={1}>
            {fold(section.id, isClosed(section.id), section.title, 'claude', true)}
            {!isClosed(section.id) && section.parts.map(part => {
              // The project list starts with its older days folded, so a long history stays short.
              const olderClosed = part.id.endsWith('-project')
              return (
                <Box key={`part-${part.id}`} flexDirection="column" marginTop={1} paddingLeft={2}>
                  {fold(part.id, isClosed(part.id), `${part.title}（${part.list.length}）`, 'claude')}
                  {!isClosed(part.id) && part.list.length === 0 && <Text dimColor wrap="wrap">{'  '}{part.empty}</Text>}
                  {!isClosed(part.id) && days(part.id, part.list, section.label, olderClosed, 2, section.withPath)}
                </Box>
              )
            })}
          </Box>
        ))}
      </Box>
    )
  })
}
