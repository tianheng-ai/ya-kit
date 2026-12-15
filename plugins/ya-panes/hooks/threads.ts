import type { Earlier, ItemBranch, Thread, ThreadBorn, ThreadItem, ThreadTurn, TreeState, Worktree } from '../types'

export const THREADS = 'threads'
export const THREADS_TITLE = '主線'

const ANSWER_LIMIT = 6000
const ASK_LIMIT = 2000
const THREAD_MAX = 40
const ITEM_MAX = 8
const DONE_MAX = 30
const TURN_MAX = 5
const TURN_ASK = 600
const TURN_ANSWER = 1500

const clip = (text: string, limit: number): string =>
  text.length <= limit ? text : `${text.slice(0, limit / 2)}\n…\n${text.slice(-limit / 2)}`

const str = (value: unknown, limit: number): string => (typeof value === 'string' ? value.trim().slice(0, limit) : '')

const FROMS = ['', 'decide', 'chat', 'me', 'review'] as const

const VIAS = ['chat', 'decide', 'gathered'] as const

const bornOf = (raw: unknown): { born?: ThreadBorn } => {
  const b = (raw ?? {}) as Record<string, unknown>
  const via = VIAS.find(v => v === b.via)
  if (typeof raw !== 'object' || !via || !str(b.at, 40)) return {}
  return { born: { at: str(b.at, 40), asked: str(b.asked, TURN_ASK), via, item: str(b.item, 120), itemId: str(b.itemId, 80) } }
}

export const bornNow = (at: string, asked: string, via: ThreadBorn['via'], item = '', itemId = ''): ThreadBorn =>
  ({ at, asked: clip(asked.trim(), TURN_ASK), via, item, itemId })

const asItem = (raw: unknown): ThreadItem | undefined => {
  if (typeof raw === 'string') return raw.trim() ? { id: '', text: raw.trim(), isDone: false, answer: '', at: '', from: '' } : undefined
  const row = (raw ?? {}) as Record<string, unknown>
  const text = str(row.text, 120)
  if (!text) return undefined
  const from = FROMS.find(f => f === row.from) ?? ''
  const later = (row.later ?? undefined) as Record<string, unknown> | undefined
  const branch = (row.branch ?? undefined) as Record<string, unknown> | undefined
  return {
    id: str(row.id, 40), text, isDone: row.isDone === true, answer: str(row.answer, 200), at: str(row.at, 40), from,
    ...(later && typeof later === 'object' && row.isDone !== true ? { later: { when: str(later.when, 120), at: str(later.at, 40) } } : {}),
    ...(str(row.by, 60) ? { by: str(row.by, 60) } : {}),
    ...(branch && typeof branch === 'object' && (str(branch.name, 200) || str(branch.commit, 64)) ? { branch: { name: str(branch.name, 200), commit: str(branch.commit, 64) } } : {}),
  }
}

const hashOf = (text: string): string => {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

export const itemIdOf = (text: string): string => `i${hashOf(bare(text) || text)}`

export const withIds = (items: ThreadItem[]): ThreadItem[] => {
  const seen = new Set<string>()
  return items.map(item => {
    const base = item.id || itemIdOf(item.text)
    let id = base
    for (let n = 2; seen.has(id); n++) id = `${base}-${n}`
    seen.add(id)
    return id === item.id ? item : { ...item, id }
  })
}

export const DOCS_MAX = 30

export const upgradeThread = (raw: unknown): Thread | undefined => {
  const row = (raw ?? {}) as Record<string, unknown>
  const id = str(row.id, 40)
  if (!id) return undefined
  const source = Array.isArray(row.items) ? row.items : Array.isArray(row.open) ? row.open : []
  const items = withIds(source.map(asItem).filter((i): i is ThreadItem => i !== undefined))
  const tree = (row.worktree ?? {}) as Record<string, unknown>
  const worktree = str(tree.dir, 400) && str(tree.branch, 120) ? { root: str(tree.root, 400), dir: str(tree.dir, 400), branch: str(tree.branch, 120), base: str(tree.base, 120) } : undefined
  const turns = (Array.isArray(row.turns) ? row.turns : [])
    .map(raw => { const r = (raw ?? {}) as Record<string, unknown>; return { asked: str(r.asked, TURN_ASK), answer: str(r.answer, TURN_ANSWER), at: str(r.at, 40) } })
    .filter(t => t.asked || t.answer)
    .slice(-TURN_MAX)
  return { id, title: str(row.title, 40) || id, parent: str(row.parent, 40), items, isDone: row.isDone === true, at: str(row.at, 40), since: str(row.since, 40), split: str(row.split, 120), turns, movedAt: str(row.movedAt, 40), ...(str(row.origin, 60) ? { origin: str(row.origin, 60) } : {}), ...(Array.isArray(row.sources) && row.sources.length ? { sources: row.sources.filter((x): x is string => typeof x === 'string').slice(0, 20) } : {}), ...(str(row.shared, 120) ? { shared: str(row.shared, 120) } : {}), ...(worktree ? { worktree } : {}), ...(str(row.handoff, 400) ? { handoff: str(row.handoff, 400) } : {}), ...(Array.isArray(row.docs) && row.docs.length ? { docs: [...new Set(row.docs.filter((x): x is string => typeof x === 'string' && x !== ''))].slice(0, DOCS_MAX) } : {}), ...bornOf(row.born) }
}

export const upgradeThreads = (raw: unknown): Thread[] => (Array.isArray(raw) ? raw.map(upgradeThread).filter((t): t is Thread => t !== undefined) : [])

export const withItemIds = (list: Thread[]): Thread[] => (list.some(t => t.items.some(i => !i.id)) ? upgradeThreads(list) : list)

export const unlater = (item: ThreadItem): ThreadItem => {
  if (!item.later) return item
  const { later: _, ...rest } = item
  return rest
}

export const isOpen = (item: ThreadItem): boolean => !item.isDone && !item.later
export const openOf = (thread: Thread): ThreadItem[] => thread.items.filter(isOpen)
export const laterOf = (thread: Thread): ThreadItem[] => thread.items.filter(i => !i.isDone && i.later !== undefined)

export const withLater = (id: string, when: string, at: string) => (t: Thread): Thread =>
  !id ? t : ({ ...t, items: t.items.map(i => (i.id === id && !i.isDone ? { ...i, later: { when: when.trim().slice(0, 120), at } } : i)) })

export const withoutLater = (id: string) => (t: Thread): Thread =>
  !id ? t : ({ ...t, items: t.items.map(i => (i.id === id ? unlater(i) : i)) })

export const stampBranch = (before: Thread[], after: Thread[], branch: ItemBranch | undefined): Thread[] => {
  if (!branch) return after
  const known = new Set(before.flatMap(t => t.items.map(i => `${t.id}/${i.id}`)))
  return after.map(t => (t.items.some(i => !i.branch && !known.has(`${t.id}/${i.id}`)) ? { ...t, items: t.items.map(i => (i.branch || known.has(`${t.id}/${i.id}`) ? i : { ...i, branch })) } : t))
}
export const doneOf = (thread: Thread): ThreadItem[] => thread.items.filter(i => i.isDone)
export const isArchived = (thread: Thread): boolean => thread.isDone || thread.movedAt !== ''

export const THREAD_PROMPT = `你在幫使用者記住一個 session 裡的討論主線和支線，讓他不會忘記還有哪些事沒談完。下面是目前的清單（JSON），以及剛結束的這一輪：使用者說了什麼、Claude 回了什麼。請更新清單。

判斷這一輪在談哪一條：
- 延續清單裡既有的一條，就用它的 id。
- 是某一條底下延伸出來的 follow-up，而且值得之後單獨談完，就開一條新的，parent 填那一條的 id。
- 跟清單裡每一條都無關的新主題，就開一條新的，parent 填 ""。
- 新開的 id 寫 "new1"、"new2"。一般的執行過程（改檔案、跑測試）不開新條。

每一條：
- title 是這條討論的主題，6 到 20 個字，單獨看也懂：寫出在談什麼東西的什麼事（例如「Decide 出題模型選擇」），不要只寫一個詞或代號（例如「split」「改版」）。清單裡原本的標題太短或看不懂，就改寫成符合這個要求的標題。
- open 是這條現在還沒談完的事（完整列出，不是只列新的），每件不超過 40 個字，寫具體，例如「review skill 要通用還是各自一個」。清單裡原本就有、而且還沒談完的，照原本的字寫，不要改寫。算還沒談完的有：Claude 問了但使用者還沒回答的問題、使用者說「之後再談」「先擱著」「等一下回來」的事、這一輪冒出來但還沒處理的 follow-up。
- done 是這一輪談完的事：已經回答、決定或做完的。清單上的事只有寫進 done 才會被當成談完；沒寫進 done 的都會繼續留著，所以談完的一定要寫進 done，寫不出結果的就不要寫。item 照清單裡那件的原字寫（清單上沒有的就寫一句話說是什麼事），answer 用一句話寫決定了什麼或結果是什麼，不超過 40 個字。
- 一條的 open 最多 ${ITEM_MAX} 件。
- from 只給新開、而且有 parent 的那條：它是從上層那一條的哪件事長出來的，照上層 open 裡那件的原字寫；是從上層這一輪剛談完的那件長出來的，就寫那件的原字。說不出是哪件，或沒有 parent，就寫 ""。既有的條目不用寫 from。

只輸出這一輪有變動的條目（含新開的），以及這一輪在談的那條 current。用繁體中文（台灣用語）。只輸出 JSON，不要其他文字，格式：
{"current":"……","threads":[{"id":"……","title":"……","parent":"","from":"","open":["……"],"done":[{"item":"……","answer":"……"}]}]}

`

export const threadPrompt = (list: Thread[], asked: string, answer: string): string => {
  const known = list.filter(t => !t.movedAt).map(t => ({ id: t.id, title: t.title, parent: t.parent, open: openOf(t).map(i => i.text), done: t.isDone }))
  return `${THREAD_PROMPT}目前的清單：\n${JSON.stringify(known)}\n\n使用者這一輪說的：\n${clip(asked, ASK_LIMIT) || '（沒有讀到）'}\n\nClaude 這一輪的回覆：\n${clip(answer, ANSWER_LIMIT)}`
}

type Change = { id: string; title: string; parent: string; from?: string; open: string[]; done: { item: string; answer: string }[] }

export const parseThreads = (text: string): { current: string; threads: Change[] } | undefined => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) return undefined
  let parsed: unknown
  try { parsed = JSON.parse(text.slice(start, end + 1)) } catch { return undefined }
  const row = (parsed ?? {}) as Record<string, unknown>
  const threads = (Array.isArray(row.threads) ? row.threads : [])
    .map(raw => {
      const t = (raw ?? {}) as Record<string, unknown>
      const open = Array.isArray(t.open) ? t.open.map(item => str(item, 80)).filter(Boolean).slice(0, ITEM_MAX) : []
      const done = (Array.isArray(t.done) ? t.done : [])
        .map(d => (typeof d === 'string' ? { item: str(d, 80), answer: '' } : { item: str((d as Record<string, unknown> | null)?.item, 80), answer: str((d as Record<string, unknown> | null)?.answer, 120) }))
        .filter(d => d.item)
      const from = str(t.from, 120)
      return { id: str(t.id, 40), title: str(t.title, 40), parent: str(t.parent, 40), ...(from ? { from } : {}), open, done }
    })
    .filter(t => t.id)
  return { current: str(row.current, 40), threads }
}

const bare = (text: string): string => text.replace(/[\s，。、：；！？「」（）,.:;!?()"'`]/g, '').toLowerCase()

export const isSame = (a: string, b: string): boolean => {
  const x = bare(a)
  const y = bare(b)
  return x !== '' && y !== '' && (x === y || (Math.min(x.length, y.length) >= 6 && (x.includes(y) || y.includes(x))))
}

const keepDone = (items: ThreadItem[]): ThreadItem[] => {
  const done = items.filter(i => i.isDone)
  const drop = new Set(done.slice(0, Math.max(0, done.length - DONE_MAX)))
  return withIds(items.filter(i => !drop.has(i)))
}

const applyChange = (old: ThreadItem[], t: Change, at: string): ThreadItem[] => {
  const items = old.map(item => {
    if (item.isDone) return item
    const settled = t.done.find(d => isSame(d.item, item.text))
    if (settled) return { ...unlater(item), isDone: true, answer: settled.answer, at, from: 'chat' as const }
    return item
  })
  for (const text of t.open) {
    const found = items.findIndex(i => isSame(i.text, text))
    if (found < 0) items.push({ id: '', text, isDone: false, answer: '', at, from: '' })
    else if (items[found]!.isDone && !t.done.some(d => isSame(d.item, text))) items[found] = { ...items[found]!, isDone: false, answer: '', at, from: '' }
  }
  for (const d of t.done) if (!items.some(i => isSame(i.text, d.item))) items.push({ id: '', text: d.item, isDone: true, answer: d.answer, at, from: 'chat' })
  return keepDone(items)
}

export const mergeThreads = (list: Thread[], change: NonNullable<ReturnType<typeof parseThreads>>, at: string, makeId: (n: number) => string, asked = ''): { list: Thread[]; current: string; grown: string[] } => {
  const known = new Set(list.map(t => t.id))
  const renamed = new Map<string, string>()
  change.threads.forEach((t, i) => {
    if (known.has(t.id)) return
    const twin = t.title ? list.find(o => !isArchived(o) && bare(o.title) === bare(t.title)) : undefined
    renamed.set(t.id, twin ? twin.id : makeId(i))
  })
  const idOf = (id: string) => renamed.get(id) ?? id
  const grown: string[] = []
  const parentOf = (id: string) => (id && (known.has(id) || renamed.has(id)) ? idOf(id) : '')
  const updated = list.map(old => {
    const t = change.threads.find(c => idOf(c.id) === old.id)
    if (!t || old.movedAt) return old
    const items = applyChange(old.items, t, at)
    if (items.some(i => !i.isDone && !old.items.some(o => !o.isDone && isSame(o.text, i.text)))) grown.push(old.id)
    return { ...old, title: t.title || old.title, items, isDone: items.some(i => !i.isDone) ? false : old.isDone, at }
  })
  const added = change.threads
    .filter(t => renamed.has(t.id) && !known.has(idOf(t.id)) && t.title)
    .map(t => {
      const parent = parentOf(t.parent)
      const from = parent && t.from ? t.from : ''
      const grewFrom = from ? list.find(o => o.id === parent)?.items.find(i => isSame(i.text, from)) : undefined
      return { id: idOf(t.id), title: t.title, parent, items: applyChange([], t, at), isDone: false, at, since: at, split: '', turns: [], movedAt: '', born: bornNow(at, asked, 'chat', grewFrom?.text ?? from, grewFrom?.id ?? '') }
    })
  const current = idOf(change.current)
  const all = [...updated, ...added]
  return { list: all.slice(-THREAD_MAX), current: all.some(t => t.id === current) ? current : '', grown }
}

export const withTurn = (list: Thread[], id: string, asked: string, answer: string, at: string): Thread[] =>
  list.map(t => (t.id !== id ? t : { ...t, turns: [...t.turns, { asked: clip(asked, TURN_ASK), answer: clip(answer, TURN_ANSWER), at }].slice(-TURN_MAX) }))

export const SPLIT_PROMPT = `下面是一個 Claude Code session 裡的一條討論主線：它的標題、上層、底下的支線、還沒談完的事、已經決定的事，以及最近幾輪在這條上的對話（截短過）。請判斷這條該不該移到另一個新的 session 單獨談。

看議題本身，不要看談了幾輪：
- 該另開：它已經是一個獨立的題目，跟上層或 session 裡其他主線關係不大；要談的範圍大，之後還有好幾件要決定或要做；在這裡繼續談會把其他主線擠掉。
- 不該另開：它還在幫上層做決定，談完就回到上層；只剩一兩件小事；它的結論會馬上影響這個 session 正在做的事。

用繁體中文（台灣用語）。只輸出 JSON，不要其他文字，格式：
{"split":true,"reason":"一句話理由，不超過 40 個字"}

`

export const splitPrompt = (thread: Thread, list: Thread[]): string => {
  const parent = list.find(t => t.id === thread.parent)
  const record = {
    title: thread.title,
    parent: parent?.title ?? '',
    others: list.filter(t => t.id !== thread.id && !isArchived(t) && t.id !== thread.parent).map(t => t.title),
    children: list.filter(t => t.parent === thread.id).map(t => t.title),
    open: openOf(thread).map(i => i.text),
    done: doneOf(thread).map(i => `${i.text}${i.answer ? `：${i.answer}` : ''}`),
    since: thread.since,
  }
  const turns = thread.turns.map((t: ThreadTurn, n) => `### 第 ${n + 1} 輪\n使用者：${t.asked || '（沒有讀到）'}\nClaude：${t.answer}`).join('\n\n')
  return `${SPLIT_PROMPT}這條主線：\n${JSON.stringify(record)}\n\n最近幾輪：\n${turns || '（沒有紀錄）'}`
}

export const parseSplit = (text: string): { reason: string } | undefined => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) return undefined
  try {
    const row = (JSON.parse(text.slice(start, end + 1)) ?? {}) as Record<string, unknown>
    const reason = str(row.reason, 120)
    if (row.split !== true || !reason) return undefined
    return { reason }
  } catch {
    return undefined
  }
}

export const leftOf = (list: Thread[]): Thread[] => list.filter(t => !isArchived(t) && (openOf(t).length > 0 || laterOf(t).length > 0))

export const latestOf = (list: Thread[]): string => list.reduce((at, t) => (t.at > at ? t.at : at), '')

export const groupOf = (dir: string, gitDir: string, exitCode: number): string => {
  const repo = gitDir.trim()
  return exitCode === 0 && repo ? `git:${repo}` : `dir:${dir}`
}

export const uniqueTitles = (list: Thread[]): Thread[] => {
  const seen = new Set<string>()
  return [...list].reverse().filter(t => {
    const key = bare(t.title)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).reverse()
}

export type Shelf = { session: string; list: Thread[]; group: string; isLive: boolean; also?: Record<string, string[]> }

export const copiesOf = (list: Thread[], source: string): string[] => list.filter(t => (t.sources ?? []).includes(source)).map(t => t.id)

export const twinsOf = (list: Thread[], id: string): string[] => {
  const one = list.find(t => t.id === id)
  return one ? list.filter(t => t.id === id || bare(t.title) === bare(one.title)).map(t => t.id) : []
}

export const earlierOf = (shelves: Shelf[], me: string, group: string, mine: Thread[], taken: string[] = []): Earlier[] => {
  const held = new Set(mine.map(t => t.id))
  const gone = new Set(taken)
  return shelves
    .filter(s => s.session !== me && s.group === group)
    .map(s => ({ session: s.session, at: latestOf(s.list), isLive: s.isLive, threads: uniqueTitles(leftOf(s.list).filter(t => !gone.has(`${s.session}/${t.id}`) && !(s.also?.[t.id] ?? []).includes(me) && !s.list.some(m => m.movedAt && bare(m.title) === bare(t.title)))).filter(t => !held.has(t.id)) }))
    .filter(e => e.threads.length)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

export type BranchState = 'here' | 'other' | 'gone'

export const branchKey = (b: ItemBranch): string => `${b.name}@${b.commit}`

export const branchesOf = (earlier: Earlier[]): ItemBranch[] => {
  const seen = new Map<string, ItemBranch>()
  for (const b of earlier) for (const t of b.threads) for (const i of t.items) if (i.branch && !i.isDone) seen.set(branchKey(i.branch), i.branch)
  return [...seen.values()]
}

export const parseBranchStates = (text: string): Record<string, BranchState> => {
  const states: Record<string, BranchState> = {}
  for (const line of text.split('\n')) {
    const [state, key] = [line.slice(0, line.indexOf(' ')), line.slice(line.indexOf(' ') + 1).trim()]
    if ((state === 'here' || state === 'other' || state === 'gone') && key) states[key] = state
  }
  return states
}

const isLeft = (t: Thread) => openOf(t).length > 0 || laterOf(t).length > 0

export const splitByBranch = (earlier: Earlier[], states: Record<string, BranchState>): Earlier[] => {
  const stateOf = (i: ThreadItem): BranchState => (i.branch && !i.isDone ? states[branchKey(i.branch)] ?? 'here' : 'here')
  const only = (t: Thread, s: BranchState): Thread => ({ ...t, items: t.items.filter(i => i.isDone || stateOf(i) === s) })
  return earlier
    .map(b => ({ ...b, threads: b.threads.map(t => only(t, 'here')).filter(isLeft), others: b.threads.map(t => only(t, 'other')).filter(isLeft) }))
    .filter(b => b.threads.length || b.others.length)
}

export const otherBranchesOf = (t: Thread): string[] => [...new Set(t.items.filter(i => !i.isDone && i.branch).map(i => i.branch!.name || i.branch!.commit.slice(0, 7)))]

export const gatherableOf = (b: Earlier): Thread[] => {
  const mixed = new Set((b.others ?? []).map(t => t.id))
  return b.threads.filter(t => !mixed.has(t.id))
}

export const withAlso = (also: Record<string, string[]>, id: string, session: string): Record<string, string[]> =>
  ({ ...also, [id]: [...(also[id] ?? []).filter(s => s !== session), session] })

export const REVIEW_EVERY = 5
export const REVIEW_PILE = 12
export const REVIEW_PILE_EVERY = 2

export const openTotal = (list: Thread[]): number => list.filter(t => !isArchived(t)).reduce((n, t) => n + openOf(t).length, 0)

export const isReviewDue = (turns: number, list: Thread[]): boolean => turns >= REVIEW_EVERY || (turns >= REVIEW_PILE_EVERY && openTotal(list) > REVIEW_PILE)

export const recentOf = (list: Thread[], n = 5): (ThreadTurn & { thread: string })[] =>
  list.flatMap(t => t.turns.map(turn => ({ ...turn, thread: t.title }))).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(-n)

export const REVIEW_PROMPT = `下面是一個 Claude Code session 的討論主線清單：每條還沒談完的事都有編號（例如 "t1:0"），也附了每條最近幾輪的對話，以及整個 session 最近幾輪的對話（都截短過）。請逐件檢查，找出其實已經不用留著的事：

- "done"：已經做完、回答或決定了。answer 寫結果，不超過 40 個字。
- "moot"：隨著討論推移，這件事已經不用解了（例如改了做法、前提不存在、被另一個決定取代）。answer 寫為什麼不用解，不超過 40 個字。
- "same"：跟清單上另一件還沒談完的事講的是同一件事（字面不同也算，例如「題目切背景後不見要不要查」和「題目重開後不見要不要存起來」）。as 填要留下的那一件的編號，留下講得比較完整的那件。這種不用摘證據，evidence 填 "重複"。

規則：
- 每一件都要有證據：evidence 從對話裡逐字摘一句（不超過 80 個字）支持你的判斷。摘不出來就不要列，那件會繼續留著。
- 只是最近沒提到，不算做完，也不算不用解。
- Claude 只是給了指令、建議或步驟，要使用者自己去做的事（例如「開新 session 讀某個檔案」「重開後確認」），使用者還沒說做了、也沒有結果，不算做完。
- 拿不準的不要列。寧可留著，也不要收錯。

只列要收掉的事。用繁體中文（台灣用語）。只輸出 JSON，不要其他文字，格式：
{"items":[{"id":"t1:0","verdict":"done","answer":"……","evidence":"……"},{"id":"t2:1","verdict":"same","as":"t1:3","answer":"跟另一件重複","evidence":"重複"}]}

`

export const reviewPrompt = (list: Thread[]): string => {
  const live = list.filter(t => !isArchived(t) && openOf(t).length)
  const rows = live.map(t => ({
    title: t.title,
    open: t.items.map((item, i) => ({ item, i })).filter(x => isOpen(x.item)).map(x => `${t.id}:${x.i} ${x.item.text}`),
    done: doneOf(t).slice(-5).map(i => `${i.text}${i.answer ? `：${i.answer}` : ''}`),
    turns: t.turns.slice(-3).map(turn => `使用者：${clip(turn.asked, 300)}\nClaude：${clip(turn.answer, 800)}`),
  }))
  const recent = recentOf(list).map(t => `【${t.thread}】使用者：${t.asked}\nClaude：${t.answer}`).join('\n\n')
  return `${REVIEW_PROMPT}主線清單：\n${JSON.stringify(rows)}\n\n整個 session 最近幾輪：\n${recent || '（沒有紀錄）'}`
}

export type Verdict = { thread: string; index: number; verdict: 'done' | 'moot' | 'same'; answer: string; evidence: string }

export const parseReview = (text: string): Verdict[] => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) return []
  try {
    const rows = (JSON.parse(text.slice(start, end + 1)) as { items?: unknown }).items
    return (Array.isArray(rows) ? rows : [])
      .map(raw => {
        const r = (raw ?? {}) as Record<string, unknown>
        const found = /^(.+):(\d+)$/.exec(str(r.id, 60))
        return { thread: found?.[1] ?? '', index: found ? Number(found[2]) : -1, verdict: r.verdict === 'moot' ? 'moot' as const : r.verdict === 'done' ? 'done' as const : r.verdict === 'same' ? 'same' as const : undefined, answer: str(r.answer, 120) || (r.verdict === 'same' ? '跟另一件重複' : ''), evidence: str(r.evidence, 200) || (r.verdict === 'same' ? '重複' : '') }
      })
      .filter((v): v is Verdict => v.index >= 0 && v.verdict !== undefined && v.answer !== '' && v.evidence !== '')
  } catch {
    return []
  }
}

const named = (list: Thread[]): Thread[] => list.map(t => (t.items.every(i => i.id) ? t : { ...t, items: withIds(t.items) }))

export const itemAt = (asked: Thread[], thread: string, index: number): string => {
  const items = asked.find(t => t.id === thread)?.items
  return items ? (withIds(items)[index]?.id ?? '') : ''
}

export const applyReview = (list: Thread[], verdicts: Verdict[], at: string, asked: Thread[] = list): { list: Thread[]; done: number; moot: number; same: number } => {
  let done = 0
  let moot = 0
  let same = 0
  const out = named(list).map(t => {
    const mine = verdicts.filter(v => v.thread === t.id)
    if (!mine.length || isArchived(t)) return t
    const items = t.items.map(item => {
      const v = mine.find(x => itemAt(asked, t.id, x.index) === item.id)
      if (!v || !isOpen(item)) return item
      if (v.verdict === 'done') done++
      else if (v.verdict === 'moot') moot++
      else same++
      return { ...item, isDone: true, answer: v.verdict === 'moot' ? `不用解了：${v.answer}` : v.verdict === 'same' ? `重複：${v.answer}` : v.answer, at, from: 'review' as const }
    })
    return { ...t, items: keepDone(items) }
  })
  return { list: out, done, moot, same }
}

export const markOf = (session: string, id: string): string => `〔主線 ${session}/${id}〕`

export const readMark = (text: string): { session: string; id: string } | undefined => {
  const found = /〔主線 ([\w-]+)\/([\w-]+)〕/.exec(text)
  return found ? { session: found[1]!, id: found[2]! } : undefined
}

export const branchOf = (list: Thread[], id: string): Thread[] => {
  const root = list.find(t => t.id === id)
  if (!root) return []
  const out: Thread[] = []
  const walk = (t: Thread, depth: number) => {
    out.push({ ...t, parent: depth ? t.parent : '', movedAt: '', split: depth ? t.split : '' })
    if (depth < 6) for (const kid of list.filter(x => x.parent === t.id && !x.movedAt)) walk(kid, depth + 1)
  }
  walk(root, 0)
  return out
}

export const shareOf = (thread: Thread, me: string, also: Record<string, string[]>, joined: Record<string, string>): string =>
  thread.shared || joined[thread.id] || ((thread.sources ?? []).length === 1 ? thread.sources![0]! : '') || ((also[thread.id] ?? []).length ? `${me}/${thread.id}` : '')

export const adoptBranch = (list: Thread[], branch: Thread[]): Thread[] => {
  const known = new Set(list.map(t => t.id))
  return [...list, ...branch.filter(t => !known.has(t.id))].slice(-THREAD_MAX)
}

export type Decision = { question: string; answer: string; thread: string; group: string }

export const SETTLE_PROMPT = `使用者剛在 Decide 分頁回答了幾個問題。下面是 session 的討論主線清單（每條的 id、標題、還沒談完的事和它們的編號），以及 Decide 的題目（每題有編號、題目、答案，和出題時判斷它屬於哪一條主線，可能是空的）。答案是「（還沒決定）」的，是使用者沒答或按了先不決定的題目。

把每一題對到清單上的哪一條的哪一件還沒談完的事（還沒決定的題目也要對，用來判斷清單上是不是已經有這件事）：
- thread 填那一條的 id；題目跟哪一條都無關就填出題時判斷的那條，那條也是空的就填 ""。
- item 填那件事的編號；那一條上沒有對得上的事就填 -1。
- 一件事只能對到一題。

只輸出 JSON，不要其他文字，格式：
{"settled":[{"q":0,"thread":"……","item":0}]}

`

export const settlePrompt = (list: Thread[], decisions: Decision[]): string => {
  const known = list.filter(t => !isArchived(t)).map(t => ({ id: t.id, title: t.title, open: t.items.map((item, i) => ({ i, item })).filter(x => isOpen(x.item)).map(x => `${x.i}. ${x.item.text}`) }))
  const asked = decisions.map((d, q) => ({ q, question: d.question, answer: d.answer || '（還沒決定）', thread: d.thread }))
  return `${SETTLE_PROMPT}主線清單：\n${JSON.stringify(known)}\n\n使用者的決定：\n${JSON.stringify(asked)}`
}

export const parseSettle = (text: string): { q: number; thread: string; item: number }[] => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) return []
  try {
    const rows = (JSON.parse(text.slice(start, end + 1)) as { settled?: unknown }).settled
    return (Array.isArray(rows) ? rows : [])
      .map(raw => { const r = (raw ?? {}) as Record<string, unknown>; return { q: typeof r.q === 'number' ? r.q : -1, thread: str(r.thread, 40), item: typeof r.item === 'number' && Number.isInteger(r.item) ? r.item : -1 } })
      .filter(r => r.q >= 0)
  } catch {
    return []
  }
}

export const settleThreads = (list: Thread[], decisions: Decision[], settled: { q: number; thread: string; item: number }[], current: string, at: string, makeId: (n: number) => string, asked: Thread[] = list): Thread[] => {
  const all = named(list).map(t => ({ ...t, items: [...t.items] }))
  const live = (id: string) => all.find(t => t.id === id && !isArchived(t))
  const made = new Map<string, string>()
  const taken = new Set<string>()
  decisions.forEach((d, q) => {
    const s = settled.find(x => x.q === q)
    let thread = live(s?.thread ?? '') ?? live(d.thread) ?? live(current)
    if (!thread) {
      const name = d.group || '其他決定'
      const id = made.get(name) ?? makeId(made.size)
      if (!made.has(name)) {
        made.set(name, id)
        all.push({ id, title: name, parent: '', items: [], isDone: false, at, since: at, split: '', turns: [], movedAt: '', born: bornNow(at, d.question, 'decide') })
      }
      thread = all.find(t => t.id === id)!
    }
    const wanted = s && thread.id === s.thread ? itemAt(asked, thread.id, s.item) : ''
    const i = wanted ? thread.items.findIndex(x => x.id === wanted) : -1
    const target = thread.items[i]
    if (!d.answer) {
      if (target && !target.isDone) taken.add(`${thread.id}:${i}`)
      else if (!thread.items.some(x => !x.isDone && isSame(x.text, d.question))) thread.items = withIds([...thread.items, { id: '', text: d.question, isDone: false, answer: '', at, from: '' }])
      thread.at = at
      return
    }
    const settledItem = { isDone: true, answer: d.answer, at, from: 'decide' as const }
    if (target && !target.isDone && !taken.has(`${thread.id}:${i}`)) {
      taken.add(`${thread.id}:${i}`)
      thread.items[i] = { ...unlater(target), ...settledItem }
    } else thread.items.push({ id: '', text: d.question, ...settledItem })
    thread.items = keepDone(thread.items)
    thread.at = at
  })
  return all.slice(-THREAD_MAX)
}

export type TreeRow = { thread: Thread; depth: number; lead: string; stem: string }

export const treeOf = (list: Thread[]): TreeRow[] => {
  const ids = new Set(list.map(t => t.id))
  const rows: TreeRow[] = []
  const walk = (parent: string, depth: number, guide: string) => {
    const kids = list.filter(x => (parent ? x.parent === parent : !x.parent || !ids.has(x.parent)))
    kids.forEach((t, k) => {
      const isLast = k === kids.length - 1
      const hasKids = depth < 6 && list.some(x => x.parent === t.id)
      const own = depth ? (isLast ? '   ' : '│  ') : ''
      rows.push({ thread: t, depth, lead: depth ? `${guide}${isLast ? '└─ ' : '├─ '}` : '', stem: `${guide}${own}${hasKids ? '│  ' : '   '}` })
      if (depth < 6) walk(t.id, depth + 1, `${guide}${own}`)
    })
  }
  walk('', 0, '')
  return rows
}

export const openCount = (list: Thread[]): number => list.filter(t => !isArchived(t) && openOf(t).length > 0).length

export const resumeText = (thread: Thread): string => {
  const open = openOf(thread)
  return open.length ? `回到「${thread.title}」這條討論。還沒談完的有：\n${open.map(item => `- ${item.text}`).join('\n')}` : `回到「${thread.title}」這條討論。`
}

const FROM_TEXT = { decide: 'Decide', chat: '聊天', me: '手動勾', review: 'Claude 檢查', '': '' } as const

export const stampOf = (iso: string): string => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(d.getMonth() + 1)}/${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}

const byText = (by: string | undefined, me: string): string => (!by || by === me ? '' : by === 'claude' ? 'Claude 解衝突' : `在另一個 session（${by.slice(0, 8)}）決定`)

export const settledText = (item: ThreadItem, me = ''): string => [item.answer && `→ ${item.answer}`, [stampOf(item.at), FROM_TEXT[item.from], byText(item.by, me)].filter(Boolean).join(' · ')].filter(Boolean).join('  ')

export const handoffText = (thread: Thread, list: Thread[], sessionId: string, tree?: Worktree, docs: string[] = []): string => {
  const parent = list.find(t => t.id === thread.parent)
  const children = list.filter(t => t.parent === thread.id)
  const open = openOf(thread)
  const done = doneOf(thread)
  return [
    `請接手討論「${thread.title}」。`,
    `這條討論來自另一個 session，session ID：${sessionId}，需要細節可以讀那個 session 的對話紀錄。`,
    ...(parent ? [`它是「${parent.title}」底下延伸出來的。`] : []),
    ...(docs.length ? ['', '先讀這些文件，內容以文件為準：', ...docs.map(d => `- ${d}`)] : []),
    ...(tree ? ['', `這是 git worktree：資料夾 ${tree.dir}，分支 ${tree.branch}，從${tree.base ? ` ${tree.base} ` : '原本的分支'}開出來。程式改動、commit 都在這裡做，做完合回 ${tree.base || '原本的分支'}。`] : []),
    '',
    '還沒談完的：',
    ...(open.length ? open.map(item => `- ${item.text}`) : ['- （清單上沒有，請先跟我確認要談什麼）']),
    ...(laterOf(thread).length ? ['', '之後再做的（現在做不了，時候到了要做）：', ...laterOf(thread).map(item => `- ${item.text}${item.later?.when ? `（${item.later.when}）` : ''}`)] : []),
    ...(done.length ? ['', '已經決定的：', ...done.map(item => `- ${item.text}${item.answer ? `：${item.answer}` : ''}`)] : []),
    ...(children.length ? ['', '底下還有這些支線：', ...children.map(c => `- ${c.title}${openOf(c).length ? `（${openOf(c).length} 件沒談完）` : ''}`)] : []),
  ].join('\n')
}

export const SLUG_PROMPT = `把下面這條討論主線的標題翻成英文，2 到 4 個英文單字，全部小寫，用連字號連起來，要能當資料夾和 git 分支的名稱（只能有英文字母、數字和連字號），例如「主線跨 session 同步」寫成 threads-sync。只輸出那串文字，不要其他字。

標題：`

export const SLUG_MAX = 40

export const slugOf = (answer: string | undefined, id: string): { slug: string; isFallback: boolean } => {
  const text = (answer ?? '').trim().split('\n')[0]!.trim().replace(/^[`'"]+|[`'".]+$/g, '').toLowerCase()
  if (/^[a-z0-9]+(?:-[a-z0-9]+){0,5}$/.test(text) && text.length <= SLUG_MAX) return { slug: text, isFallback: false }
  const safe = id.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, SLUG_MAX)
  return { slug: safe || 'thread', isFallback: true }
}

export const parseTreeState = (text: string): TreeState | undefined => {
  const [e, b, m] = text.trim().split(/\s+/)
  return e === undefined || b === undefined || m === undefined ? undefined : { exists: e === '1', hasBranch: b === '1', isMerged: m === '1' }
}

export const isTreeLeft = (s: TreeState | undefined): boolean => s !== undefined && (s.exists || s.hasBranch)

export const treeSteps = (tree: Worktree, s: TreeState): { text: string; command: string }[] => {
  const q = (x: string) => (/^[\w./-]+$/.test(x) ? x : `'${x.replace(/'/g, `'\\''`)}'`)
  const steps: { text: string; command: string }[] = []
  if (s.hasBranch && !s.isMerged) steps.push({ text: `分支 ${tree.branch} 還沒合回 ${tree.base || '原本的分支'}`, command: `cd ${q(tree.root)} && ${tree.base ? `git switch ${q(tree.base)} && ` : ''}git merge ${q(tree.branch)}` })
  if (s.exists) steps.push({ text: `worktree 資料夾 ${tree.dir} 還在`, command: `git -C ${q(tree.root)} worktree remove ${q(tree.dir)}` })
  if (s.hasBranch) steps.push({ text: `分支 ${tree.branch} 還沒刪`, command: `git -C ${q(tree.root)} branch -d ${q(tree.branch)}` })
  return steps
}

export const HANDOFFS = '.claude/handoffs'

export const tildeOf = (path: string, home: string): string => (home && path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path)

export const withDocs = (paths: string[]) => (t: Thread): Thread => {
  const docs = [...new Set([...(t.docs ?? []), ...paths])].slice(0, DOCS_MAX)
  return docs.length === (t.docs ?? []).length ? t : { ...t, docs }
}

export const withoutDoc = (path: string) => (t: Thread): Thread => ({ ...t, docs: (t.docs ?? []).filter(d => d !== path) })

export const movedDoc = (from: string, to: string) => (t: Thread): Thread => (t.docs?.includes(from) ? { ...t, docs: t.docs.map(d => (d === from ? to : d)) } : t)

export const RELATED_DOCS_PROMPT = `下面是一條要移到新 session 的討論主線（標題、還沒談完的事、已經決定的事），以及這個專案還沒收進 done/ 的交接檔（每份有編號、檔名和開頭幾行）。請找出新的 session 接手這條時應該先讀的交接檔：

- 算有關：在談同一件事；是這條的設計、前情或上層的交接；這條還沒談完的事要靠它的內容才做得下去。
- 不算：只是同一個專案、主題不同；只是順帶提到。
- 拿不準的不要列，寧可少帶。

只輸出 JSON，不要其他文字，格式：
{"related":[1,3]}

`

export const relatedDocsPrompt = (thread: Thread, files: { name: string; head: string }[]): string => {
  const record = { title: thread.title, open: openOf(thread).map(i => i.text), later: laterOf(thread).map(i => i.text), done: doneOf(thread).map(i => i.text) }
  const list = files.map((f, n) => `[${n + 1}] ${f.name}\n${f.head.slice(0, 1200)}`).join('\n\n')
  return `${RELATED_DOCS_PROMPT}主線：\n${JSON.stringify(record)}\n\n交接檔：\n${list}`
}

export const parseRelated = (text: string, count: number): number[] => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) return []
  try {
    const row = (JSON.parse(text.slice(start, end + 1)) ?? {}) as { related?: unknown }
    return [...new Set((Array.isArray(row.related) ? row.related : []).filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= count))]
  } catch {
    return []
  }
}

export const projectOf = (remote: string, main: string, dir: string): string => {
  const found = /[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(remote.trim())
  if (found) return `${found[1]}/${found[2]}`
  const base = (path: string) => path.replace(/\/+$/, '').split('/').pop() ?? ''
  return (base(main) || base(dir) || 'misc').replace(/[^\w.-]+/g, '-')
}

export const dayOf = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const handoffPath = (project: string, day: string, slug: string, n = 1): string => `${HANDOFFS}/${project}/${day}-${slug}${n > 1 ? `-${n}` : ''}.md`

export type HandoffStatus = 'open' | 'taken' | 'done'

export const handoffHead = (h: { project: string; created: string; from: string; status: HandoffStatus; takenBy: string; threads: string }): string =>
  `---\nproject: ${h.project}\ncreated: ${h.created}\nfrom_session: ${h.from}\nstatus: ${h.status}\ntaken_by: ${h.takenBy}\nthreads: ${h.threads}\n---\n\n`

export const withStatus = (text: string, status: HandoffStatus, takenBy?: string): string => {
  const head = /^---\n[\s\S]*?\n---\n/.exec(text)
  if (!head) return text
  let top = head[0].replace(/^status:.*$/m, `status: ${status}`)
  if (takenBy !== undefined) top = /^taken_by:.*$/m.test(top) ? top.replace(/^taken_by:.*$/m, `taken_by: ${takenBy}`) : top.replace(/\n---\n$/, `\ntaken_by: ${takenBy}\n---\n`)
  return top + text.slice(head[0].length)
}

export const statusOf = (text: string): HandoffStatus | undefined => {
  const found = /^---\n[\s\S]*?^status:\s*(open|taken|done)\b[\s\S]*?\n---\n/m.exec(text)
  return found ? (found[1] as HandoffStatus) : undefined
}

export const doneDir = (path: string): string => path.replace(/\/([^/]+)$/, '/done/$1')
export const undoneDir = (path: string): string => path.replace(/\/done\/([^/]+)$/, '/$1')

export const GATHER_PROMPT = `使用者開了一個新的 Claude Code session，要把同一個專案之前幾個 session 還沒談完的討論主線全部帶進來。下面有：之前的主線（每條有代號 e1、e2…，每件還沒談完的事有編號，例如 "e1:0"，也附了那條最近的對話）、這個 session 已經有的主線（代號 t 開頭或其他），以及這個專案最近的 git commit。請整理成一份不重複、只留還要談的清單：

1. 分組：講同一件事的主線放同一組（例如標題不同但其實是同一個議題）。每條 e 主線都要放進剛好一組。跟這個 session 已有的某條是同一件事，into 填那條的代號；否則 into 填 ""，並寫一個新標題（6～20 個字，單獨看得懂在談什麼）。
2. 逐件檢查還沒談完的事，找出其實不用留著的：
   - "done"：已經做完、回答或決定了（例如 git commit 已經做了這件事）。answer 寫結果。
   - "moot"：已經不用解了（改了做法、前提不存在、被別的決定取代）。answer 寫為什麼。
   - "same"：跟另一件還要留著的事重複。as 填那一件的編號。
   "same" 要積極找：字面不同但講同一件事的都算（例如「題目切背景後不見要不要查」和「題目重開後不見要不要存起來」），跨主線、跟這個 session 已有的事重複也算（as 填那件的編號，這個 session 的事編號寫成 "代號:序號"）。"same" 不用摘證據，evidence 填 "重複"。
   "done"、"moot" 要有證據：evidence 從下面的資料（包括這個 session 最近的對話）逐字摘一句（不超過 80 個字）。摘不出來就不要列，那件會留著。只是很久沒提到，不算做完。拿不準的不要列。

用繁體中文（台灣用語）。answer 不超過 40 個字。只輸出 JSON，不要其他文字，格式：
{"groups":[{"ids":["e1","e3"],"into":"","title":"……"}],"items":[{"id":"e1:0","verdict":"done","answer":"……","evidence":"……"},{"id":"e3:1","verdict":"same","as":"e1:2","answer":"跟另一件重複","evidence":"……"}]}

`

export const GATHERED = '⤵ 帶進來'

export type Gathered = { key: string; session: string; isLive: boolean; thread: Thread }

export const gatherPrompt = (rows: Gathered[], mine: Thread[], commits: string): string => {
  const earlier = rows.map(r => ({
    id: r.key,
    from: stampOf(r.thread.at) || r.session.slice(0, 8),
    title: r.thread.title,
    open: r.thread.items.map((item, i) => ({ item, i })).filter(x => isOpen(x.item)).map(x => `${r.key}:${x.i} ${x.item.text}`),
    done: doneOf(r.thread).slice(-3).map(i => `${i.text}${i.answer ? `：${i.answer}` : ''}`),
    turns: r.thread.turns.slice(-2).map(turn => `使用者：${clip(turn.asked, 300)}\nClaude：${clip(turn.answer, 600)}`),
  }))
  const here = mine.filter(t => !isArchived(t)).map(t => ({ id: t.id, title: t.title, open: t.items.map((item, i) => ({ item, i })).filter(x => isOpen(x.item)).map(x => `${t.id}:${x.i} ${x.item.text}`) }))
  const recent = recentOf(mine, 8).map(t => `【${t.thread}】使用者：${clip(t.asked, 400)}\nClaude：${clip(t.answer, 1000)}`).join('\n\n')
  return `${GATHER_PROMPT}之前的主線：\n${JSON.stringify(earlier)}\n\n這個 session 已有的主線：\n${JSON.stringify(here)}\n\n這個 session 最近的對話：\n${recent || '（還沒有）'}\n\n最近的 git commit：\n${commits.trim() || '（沒有 git，或沒有 commit）'}`
}

export type GatherPlan = { groups: { ids: string[]; into: string; title: string }[]; items: { key: string; index: number; verdict: 'done' | 'moot' | 'same'; as: string; answer: string; evidence: string }[] }

export const parseGather = (text: string): GatherPlan | undefined => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) return undefined
  try {
    const row = (JSON.parse(text.slice(start, end + 1)) ?? {}) as Record<string, unknown>
    const groups = (Array.isArray(row.groups) ? row.groups : []).map(raw => {
      const g = (raw ?? {}) as Record<string, unknown>
      return { ids: (Array.isArray(g.ids) ? g.ids : []).map(x => str(x, 20)).filter(Boolean), into: str(g.into, 40), title: str(g.title, 40) }
    }).filter(g => g.ids.length)
    const items = (Array.isArray(row.items) ? row.items : []).map(raw => {
      const r = (raw ?? {}) as Record<string, unknown>
      const found = /^(.+):(\d+)$/.exec(str(r.id, 40))
      const verdict = r.verdict === 'done' || r.verdict === 'moot' || r.verdict === 'same' ? r.verdict : undefined
      return { key: found?.[1] ?? '', index: found ? Number(found[2]) : -1, verdict, as: str(r.as, 40), answer: str(r.answer, 120), evidence: str(r.evidence, 200) }
    }).filter((v): v is GatherPlan['items'][number] => v.index >= 0 && v.verdict !== undefined && (v.verdict === 'same' || (v.evidence !== '' && v.answer !== '')))
    return { groups, items }
  } catch {
    return undefined
  }
}

const gatheredBorn = (first: ThreadBorn | undefined, at: string): ThreadBorn =>
  first ? { ...first, via: 'gathered' } : bornNow(at, '', 'gathered')

export const applyGather = (mine: Thread[], rows: Gathered[], plan: GatherPlan, at: string, makeId: (n: number) => string): { list: Thread[]; made: number; done: number; moot: number; same: number } => {
  const byKey = new Map(rows.map(r => [r.key, r]))
  const used = new Set<string>()
  const groups = plan.groups.map(g => ({ ...g, ids: g.ids.filter(id => byKey.has(id) && !used.has(id) && (used.add(id), true)) })).filter(g => g.ids.length)
  for (const r of rows) if (!used.has(r.key)) groups.push({ ids: [r.key], into: '', title: '' })
  let done = 0
  let moot = 0
  let same = 0
  const itemsOf = (key: string): ThreadItem[] => byKey.get(key)!.thread.items.map((item, i) => {
    const v = plan.items.find(x => x.key === key && x.index === i)
    if (!v || !isOpen(item)) return item
    if (v.verdict === 'done') done++
    else if (v.verdict === 'moot') moot++
    else same++
    const answer = v.verdict === 'moot' ? `不用解了：${v.answer}` : v.verdict === 'same' ? `重複：${v.answer || '跟另一件一樣'}` : v.answer
    return { ...item, isDone: true, answer, at, from: 'review' as const }
  })
  const merge = (base: ThreadItem[], more: ThreadItem[]): ThreadItem[] => {
    const out = [...base]
    for (const item of more) {
      if (!item.isDone && out.some(x => !x.isDone && isSame(x.text, item.text))) { same++; continue }
      if (item.isDone && out.some(x => x.isDone && isSame(x.text, item.text))) continue
      out.push(item)
    }
    return keepDone(out)
  }
  let list = mine.map(t => ({ ...t }))
  let made = 0
  groups.forEach((g, n) => {
    const members = g.ids.map(id => byKey.get(id)!.thread)
    const items = g.ids.reduce<ThreadItem[]>((all, id) => merge(all, itemsOf(id)), [])
    const turns = members.flatMap(t => t.turns).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(-TURN_MAX)
    const target = list.find(t => t.id === g.into && !isArchived(t))
    if (target) {
      const mergedItems = merge(target.items, items)
      list = list.map(t => (t.id === target.id ? { ...t, items: mergedItems, turns: [...t.turns, ...turns].slice(-TURN_MAX), at, origin: t.origin || GATHERED, sources: [...(t.sources ?? []), ...g.ids.map(id => `${byKey.get(id)!.session}/${byKey.get(id)!.thread.id}`)] } : t))
      return
    }
    const hasOpen = items.some(i => !i.isDone)
    list.push({ id: makeId(n), title: g.title || members[0]!.title, parent: '', items, isDone: !hasOpen, at, since: members[0]!.since || at, split: '', turns, movedAt: '', origin: GATHERED, sources: g.ids.map(id => `${byKey.get(id)!.session}/${byKey.get(id)!.thread.id}`), born: gatheredBorn(members[0]!.born, at) })
    made++
  })
  return { list: list.slice(-THREAD_MAX), made, done, moot, same }
}
