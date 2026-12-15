import type { Ask, Conflict, OpKind, Outcome, Resolved, Thread, ThreadItem, ThreadOp, ThreadTurn } from '../types'

export type { Ask, Conflict, OpKind, Outcome, Resolved, ThreadOp }
import { isSame, unlater } from './threads'

export type Draft = Omit<ThreadOp, 'n' | 'session' | 'seen'>
export type Logs = Record<string, ThreadOp[]>
export type Folded = { items: ThreadItem[]; docs: string[]; moved: Record<string, string>; done: Record<string, string>; conflicts: Conflict[]; resolved: Resolved[]; asks: Ask[] }

export const sharedIdOf = (session: string, id: string): string => `${session}/${id}`
export const opsKey = (shared: string, session: string): string => `ops:${shared}:${session}`
export const refOf = (op: ThreadOp): string => `${op.session}#${op.n}`

const clocksOf = (logs: Logs): Map<ThreadOp, number> => {
  const clocks = new Map<ThreadOp, number>()
  const busy = new Set<ThreadOp>()
  const clock = (op: ThreadOp): number => {
    const known = clocks.get(op)
    if (known !== undefined) return known
    if (busy.has(op)) return 0
    busy.add(op)
    const own = logs[op.session] ?? []
    const before = [own[op.n - 2], ...Object.entries(op.seen).map(([s, k]) => (s === op.session ? undefined : logs[s]?.[Math.min(k, logs[s]!.length) - 1]))]
    const value = 1 + Math.max(0, ...before.filter((x): x is ThreadOp => x !== undefined).map(clock))
    busy.delete(op)
    clocks.set(op, value)
    return value
  }
  for (const ops of Object.values(logs)) ops.forEach(clock)
  return clocks
}

const orderBy = (clocks: Map<ThreadOp, number>) => (a: ThreadOp, b: ThreadOp): number =>
  (clocks.get(a) ?? 0) - (clocks.get(b) ?? 0) || (a.at < b.at ? -1 : a.at > b.at ? 1 : a.session < b.session ? -1 : a.session > b.session ? 1 : a.n - b.n)

export const isConcurrent = (a: ThreadOp, b: ThreadOp): boolean =>
  a.session !== b.session && (a.seen[b.session] ?? 0) < b.n && (b.seen[a.session] ?? 0) < a.n

const ITEM_KINDS = new Set<OpKind>(['check', 'uncheck', 'later', 'unlater', 'resolve'])

const outcomeOf = (op: ThreadOp): string => {
  if (op.kind === 'check') return `done:${op.answer ?? ''}`
  if (op.kind === 'later') return `later:${op.when ?? ''}`
  if (op.kind === 'resolve') return op.isDone ? `done:${op.answer ?? ''}` : op.when !== undefined ? `later:${op.when}` : 'open'
  return 'open'
}

export const foldOps = (logs: Logs): Folded => {
  const all = Object.values(logs).flat().sort(orderBy(clocksOf(logs)))
  const items: ThreadItem[] = []
  const alias = new Map<string, string>()
  const idOf = (id: string) => alias.get(id) ?? id
  const find = (id: string | undefined) => (id ? items.find(i => i.id === idOf(id)) : undefined)
  const moved: Record<string, string> = {}
  const done: Record<string, string> = {}
  let docs: string[] = []
  const resolved: Resolved[] = []
  const asked: Ask[] = []
  const add = (item: ThreadItem) => {
    if (find(item.id)) return
    const twin = !item.isDone ? items.find(o => !o.isDone && isSame(o.text, item.text)) : undefined
    if (twin) alias.set(item.id, twin.id)
    else items.push(item)
  }
  const set = (id: string | undefined, change: (item: ThreadItem) => ThreadItem) => {
    const at = items.findIndex(i => i.id === idOf(id ?? ''))
    if (at >= 0) items[at] = change(items[at]!)
  }
  const settle = (op: ThreadOp, by: string) => (item: ThreadItem): ThreadItem => ({ ...unlater(item), isDone: true, answer: op.answer ?? '', at: op.at, from: op.from ?? item.from, by })
  const reopen = (item: ThreadItem): ThreadItem => {
    const { by: _, ...rest } = unlater(item)
    return { ...rest, isDone: false, answer: '', at: '', from: '' }
  }
  for (const op of all) {
    if (op.kind === 'seed') for (const item of op.items ?? []) add({ ...item })
    else if (op.kind === 'add' && op.item && op.text) add({ id: op.item, text: op.text, isDone: false, answer: '', at: op.at, from: op.from ?? '' })
    else if (op.kind === 'check') set(op.item, settle(op, op.session))
    else if (op.kind === 'uncheck') set(op.item, reopen)
    else if (op.kind === 'later') set(op.item, item => (item.isDone ? item : { ...item, later: { when: op.when ?? '', at: op.at } }))
    else if (op.kind === 'unlater') set(op.item, unlater)
    else if (op.kind === 'move') moved[op.session] = op.at
    else if (op.kind === 'unmove') delete moved[op.session]
    else if (op.kind === 'doc' && op.text) docs = [...docs.filter(d => d !== op.text), op.text]
    else if (op.kind === 'undoc' && op.text) docs = docs.filter(d => d !== op.text)
    else if (op.kind === 'done') done[op.session] = op.at
    else if (op.kind === 'undone') delete done[op.session]
    else if (op.kind === 'resolve' && op.item) {
      const by = op.from === 'me' ? op.session : 'claude'
      set(op.item, item => (op.isDone ? settle(op, by)(item) : op.when !== undefined ? { ...reopen(item), later: { when: op.when, at: op.at } } : reopen(item)))
      resolved.push({ item: idOf(op.item), why: op.why ?? '', session: op.session, at: op.at, ref: refOf(op), of: op.of ?? [], isMine: op.from === 'me' })
    } else if (op.kind === 'ask' && op.item) asked.push({ item: idOf(op.item), of: op.of ?? [], why: op.why ?? '', options: op.options ?? [], ref: refOf(op) })
  }
  const isSettled = (a: ThreadOp, b: ThreadOp) => resolved.some(r => r.of.includes(refOf(a)) && r.of.includes(refOf(b)))
  const conflicts: Conflict[] = []
  const touching = all.filter(op => ITEM_KINDS.has(op.kind) && op.kind !== 'resolve' && op.item)
  touching.forEach((a, i) => {
    for (const b of touching.slice(i + 1)) {
      if (idOf(a.item!) !== idOf(b.item!) || !isConcurrent(a, b) || outcomeOf(a) === outcomeOf(b) || isSettled(a, b)) continue
      conflicts.push({ item: idOf(a.item!), ops: [a, b] })
    }
  })
  const leaving = all.filter(op => op.kind === 'move' || op.kind === 'done')
  for (const a of leaving) {
    for (const b of all.filter(op => op.kind === 'add' && op.item && isConcurrent(a, op))) {
      if (!isSettled(a, b) && find(b.item)) conflicts.push({ item: idOf(b.item!), ops: [a, b] })
    }
  }
  const place = new Map(all.map((op, k) => [refOf(op), k]))
  const asks = asked.filter(a => !resolved.some(r => a.of.every(ref => r.of.includes(ref)) && (place.get(r.ref) ?? -1) > (place.get(a.ref) ?? -1)))
  return { items, docs, moved, done, conflicts, resolved, asks }
}

export const outcomeOfOp = (op: ThreadOp): Outcome => {
  if (op.kind === 'check') return { label: `決定：${op.answer || '（沒寫結果）'}`, isDone: true, answer: op.answer ?? '' }
  if (op.kind === 'later') return { label: `📌 之後再做${op.when ? `：${op.when}` : ''}`, isDone: false, when: op.when ?? '' }
  if (op.kind === 'add') return { label: '留著，還沒談完', isDone: false }
  return { label: '還沒談完', isDone: false }
}

const MINE = new Set(['me', 'decide'])

export const redFlagOf = (c: Conflict): string => {
  const [a, b] = c.ops
  if (a.kind === 'check' && b.kind === 'check' && MINE.has(a.from ?? '') && MINE.has(b.from ?? '')) return '兩邊都是你親手做的決定'
  if ((a.kind === 'later') !== (b.kind === 'later') && (a.kind === 'check' || b.kind === 'check')) return '一邊說之後再做，另一邊已經決定了'
  return ''
}

export const isThreadLevel = (c: Conflict): boolean => c.ops[0].kind === 'move' || c.ops[0].kind === 'done'

export const resolverOf = (c: Conflict, live: Set<string>, me: string): boolean => c.ops[1].session === me || (!live.has(c.ops[1].session) && c.ops[0].session === me) || (!live.has(c.ops[1].session) && !live.has(c.ops[0].session))

export const CONFLICT_PROMPT = `同一條討論主線同時在兩個 Claude Code session 裡進行。兩邊在還沒看到對方之前，對同一件事做了不同的決定。下面有這件事、兩邊的決定（a 和 b，各自是哪個 session、什麼時候、從哪裡來），以及兩邊最近幾輪的對話（截短過）。請判斷該怎麼辦：

- "a" 或 "b"：採用其中一邊。適合：一邊明顯是看了更多資訊後才改的；一邊是使用者親手決定（來源是 Decide 或手動勾，或對話裡使用者明講），另一邊只是 Claude 從對話推斷的，就採用使用者親手的那邊。
- "merge"：兩個答案其實相容、可以並存。answer 寫合併後的結果，只能用兩邊說過的內容，不能加進兩邊都沒說過的新決定。
- "ask"：交給使用者自己決定。遇到下面任何一種一定要選 "ask"，不要自己挑：
  1. 兩個答案直接相反（要做／不做、留／刪、二選一），對話裡又看不出使用者偏好哪個。
  2. 任一邊的答案照做後很難回頭：刪資料或檔案、發布或推上去、寄出或分享給別人、花錢、發版、改對外的介面或格式。
  3. 任一邊已經照它的答案動手了（對話裡看得到已經 commit、寫了檔案、發布了）。
  4. 牽涉到別人或對外的承諾：截止日、誰負責、要跟誰說、預算。
  5. 牽涉到安全、隱私、帳號密碼、個人資料。
  6. 要合併就得加進新的決定。
  7. 你拿不準。

why 用一句話寫理由，不超過 60 個字。用繁體中文（台灣用語）。只輸出 JSON，不要其他文字，格式：
{"pick":"a","answer":"合併時才填","why":"……"}

`

const FROM_TEXT: Record<string, string> = { decide: 'Decide', chat: '聊天', me: '手動勾', review: 'Claude 檢查', '': '' }

const sideOf = (op: ThreadOp) => ({ session: op.session.slice(0, 8), at: op.at, from: FROM_TEXT[op.from ?? ''] || op.from || '', decision: outcomeOfOp(op).label })

const turnsText = (turns: ThreadTurn[]) => turns.slice(-3).map(t => `使用者：${t.asked.slice(0, 400)}\nClaude：${t.answer.slice(0, 900)}`).join('\n\n') || '（沒有紀錄）'

export const conflictPrompt = (c: Conflict, item: string, title: string, turnsA: ThreadTurn[], turnsB: ThreadTurn[]): string =>
  `${CONFLICT_PROMPT}主線：${title}\n這件事：${item}\n\na：${JSON.stringify(sideOf(c.ops[0]))}\nb：${JSON.stringify(sideOf(c.ops[1]))}\n\na 那邊最近的對話：\n${turnsText(turnsA)}\n\nb 那邊最近的對話：\n${turnsText(turnsB)}`

export type Verdict = { pick: 'a' | 'b' | 'merge' | 'ask'; answer: string; why: string }

export const parseConflict = (text: string): Verdict | undefined => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) return undefined
  try {
    const row = (JSON.parse(text.slice(start, end + 1)) ?? {}) as Record<string, unknown>
    const pick = row.pick === 'a' || row.pick === 'b' || row.pick === 'merge' || row.pick === 'ask' ? row.pick : undefined
    const why = typeof row.why === 'string' ? row.why.trim().slice(0, 120) : ''
    const answer = typeof row.answer === 'string' ? row.answer.trim().slice(0, 200) : ''
    if (!pick || (pick === 'merge' && !answer)) return undefined
    return { pick, answer, why: why || (pick === 'ask' ? '要你自己決定' : '') }
  } catch {
    return undefined
  }
}

export const resolveDraft = (c: Conflict, outcome: Outcome, why: string, at: string, isMine = false): Draft =>
  ({ kind: 'resolve', item: c.item, of: c.ops.map(refOf), isDone: outcome.isDone, ...(outcome.answer !== undefined ? { answer: outcome.answer } : {}), ...(outcome.when !== undefined && !outcome.isDone ? { when: outcome.when } : {}), why, at, ...(isMine ? { from: 'me' as const } : {}) })

export const askDraft = (c: Conflict, why: string, at: string, extra: Outcome[] = []): Draft =>
  ({ kind: 'ask', item: c.item, of: c.ops.map(refOf), why, at, options: [...c.ops.map(outcomeOfOp), ...extra] })

export type Shape = { items: ThreadItem[]; movedAt: string; isDone: boolean; docs?: string[] }

export const diffOps = (was: Shape, now: Shape, at: string): Draft[] => {
  const out: Draft[] = []
  for (const item of now.items) {
    const prev = was.items.find(i => i.id === item.id)
    const stamp = item.at || at
    if (!prev) {
      out.push({ kind: 'add', item: item.id, text: item.text, at: stamp, from: item.from })
      if (item.isDone) out.push({ kind: 'check', item: item.id, answer: item.answer, from: item.from, at: stamp })
      else if (item.later) out.push({ kind: 'later', item: item.id, when: item.later.when, at: item.later.at || stamp })
      continue
    }
    if (!prev.isDone && item.isDone) out.push({ kind: 'check', item: item.id, answer: item.answer, from: item.from, at: stamp })
    else if (prev.isDone && !item.isDone) out.push({ kind: 'uncheck', item: item.id, at })
    if (!item.isDone && item.later && (!prev.later || prev.later.when !== item.later.when)) out.push({ kind: 'later', item: item.id, when: item.later.when, at: item.later.at || at })
    else if (!item.isDone && !item.later && prev.later && !prev.isDone) out.push({ kind: 'unlater', item: item.id, at })
  }
  for (const doc of now.docs ?? []) if (!(was.docs ?? []).includes(doc)) out.push({ kind: 'doc', text: doc, at })
  for (const doc of was.docs ?? []) if (!(now.docs ?? []).includes(doc)) out.push({ kind: 'undoc', text: doc, at })
  if (!was.movedAt && now.movedAt) out.push({ kind: 'move', at: now.movedAt })
  else if (was.movedAt && !now.movedAt) out.push({ kind: 'unmove', at })
  if (!was.isDone && now.isDone) out.push({ kind: 'done', at })
  else if (was.isDone && !now.isDone) out.push({ kind: 'undone', at })
  return out
}

export const appendOps = (mine: ThreadOp[], others: Logs, drafts: Draft[], session: string): ThreadOp[] => {
  const seen = Object.fromEntries(Object.entries(others).filter(([s]) => s !== session).map(([s, ops]) => [s, ops.length]))
  return [...mine, ...drafts.map((d, k) => ({ ...d, n: mine.length + k + 1, session, seen }))]
}

export const seedOf = (thread: Thread, at: string): Draft => ({ kind: 'seed', at, items: thread.items.map(i => ({ ...i })) })

export const upgradeOps = (raw: unknown): ThreadOp[] =>
  (Array.isArray(raw) ? raw : []).filter((op): op is ThreadOp => {
    const o = (op ?? {}) as Record<string, unknown>
    return typeof o.n === 'number' && typeof o.session === 'string' && typeof o.kind === 'string' && typeof o.at === 'string'
  }).map(op => ({ ...op, seen: op.seen && typeof op.seen === 'object' ? op.seen : {} }))
