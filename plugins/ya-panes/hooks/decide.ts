import type { Question, Round } from '../types'

const SOURCE_LIMIT = 12000
const QUESTION_MAX = 12
const OPTION_MAX = 4

export const clip = (text: string, limit = SOURCE_LIMIT): string =>
  text.length <= limit ? text : `${text.slice(0, limit / 2)}\n…\n${text.slice(-limit / 2)}`

export const ASK_PROMPT = `下面是 AI 助理 Claude 給使用者的最後一則回覆，前面附了這一輪之前的幾輪對話當背景。找出最後那則回覆裡需要使用者決定、確認或選擇的事：Claude 問的問題、提出的方案或建議、是非題、等使用者確認才會做的事。把每一件整理成一題選擇題，再把有共同脈絡的題目分成一群。

哪些事要出題：
- 只整理最後那則回覆裡真的在等使用者表態的事，不要自己發明問題（下面「警告和前提條件」是例外）。前幾輪的對話只拿來理解背景，不從裡面出題。
- 單純的資訊、已經做完的事、給使用者自己執行的指令都不算。
- 交代使用者自己去做的事不出題，例如「要你自己動手」「等你比對」「你看一下再說」「要你在某台電腦上執行」。只有 Claude 給了選項，或要等使用者回答 Claude 才會繼續的事，才出題。
- 只有一種合理做法、不需要使用者選的事不出題。
- 沒有任何需要使用者決定的事，就輸出 {"groups":[]}。

警告和前提條件：
- 回覆裡的警告（例如「⚠」「注意」「會影響」「要小心」）和前提條件（例如「要先…才能…」「前提是…」），Claude 沒有直接問，也可能需要使用者決定。
- 判準：想像使用者回答「不做」或「不同意」，Claude 接下來的做法會不會不一樣？會不一樣才出題。例如「要只處理天衡，skill 要先加專案過濾」要出題（不加過濾，Claude 會讀到別的專案）；「記得重新載入」「這會花一點錢」「測試只在本機跑過」這類單純提醒不出題。
- 前提條件如果只是某個既有題目的前提，把它寫進那題的選項（例如「照做，並先加專案過濾」），不另外出題。
- 從警告或前提條件來的題，每則回覆最多 2 題，挑影響最大的。這種題加上 "from":"warning"；其他題不要加 from。

分群：
- 回覆本身有分段（例如小標題、表格分區、「先決定」「不急的」這類分類）時，照回覆的分段分群。
- 沒有分段時，同一個主題、同一個脈絡底下的題目放同一群。主題相近的單題盡量併成一群，群數越少越好；真的不相干才各自一群。
- name 是這群的主題標籤，不超過 12 個字，例如「mini 遷移」「P0 票」。
- thread 是這群在談主線清單裡的哪一條，填那一條的 id；對不到或清單是空的就填空字串。
- context 用一句話寫這群題目共同的背景（不超過 50 個字），讓使用者不用回頭看回覆也知道在談什麼。各題只寫自己不同的細節，不要重複 context。

每一題：
- q 是完整的問句，結尾用問號，單獨看也懂，直接寫出指的是什麼，不用「這個」「上述」這類代稱，不超過 60 個字。
- kind 是 "one"（只能選一個，是非題也算）或 "many"（可以選好幾個）。
- quote 從最後那則回覆裡逐字摘出跟這題最相關的一段原文，不超過 150 個字，不要改寫。
- trail 用一兩句話寫這件事在前幾輪是怎麼來的（例如「你上一輪問過要不要同步，那時選了 D 方案」）；跟前幾輪無關就寫空字串。不超過 80 個字。
- options 是 2 到 4 個選項。每個選項：
  - label 是選項名稱，不超過 24 個字。是非題用「是」「否」或更貼切的說法（例如「照做」「先不要」）。回覆裡有列出選項就照它的選項寫。
  - about 用一句話說明選這個會怎樣，不超過 40 個字。
  - good 是這個選項的好處，bad 是壞處，各不超過 40 個字。只能根據回覆和前幾輪的內容寫；回覆沒提到、你也推不出確定的好處或壞處，就寫空字串，不要自己編。
- 不要放「先不決定」「之後再說」這類選項，畫面上每題都已經有「先不決定」。
- 選項是使用者要回給 Claude 的話，用使用者的口吻寫：「我」是使用者，「你」是 Claude（例如寫「同意你去查」，不要寫「同意我去查」）。
- best 是 Claude 建議的那個選項在 options 裡的位置（從 0 算起）。回覆裡 Claude 有建議（例如寫了「我的建議」「建議先」「我可以…」）才填，並把建議的選項放第一個（best 就是 0）；沒有建議就填 -1，不要替使用者挑。
- Claude 跟使用者要資料（例如票號、工時、檔名）時，q 直接寫要填什麼（例如「P0 那張票的票號是？」），options 放「在下面 ✏️ 寫給你」，以及回覆裡提到的其他做法（例如「同意你自己去查」）。

用繁體中文（台灣用語）。只輸出 JSON，不要其他文字，格式：
{"groups":[{"name":"……","thread":"","context":"……","questions":[{"q":"……？","kind":"one","quote":"……","trail":"……","best":0,"options":[{"label":"……","about":"……","good":"……","bad":"……"}]},{"q":"……？","kind":"one","from":"warning","quote":"……","trail":"","best":-1,"options":[{"label":"……","about":"……","good":"","bad":""}]}]}]}

`

const TRAIL_TURNS = 3
const TRAIL_ASK = 600
const TRAIL_WORK = 1200

export const trailText = (turns: { text: string; work: string }[]): string => {
  if (!turns.length) return ''
  const earlier = turns.slice(0, -1).slice(-TRAIL_TURNS)
  const lines = earlier.map(t => `使用者：${clip(t.text, TRAIL_ASK)}\nClaude：${clip(t.work, TRAIL_WORK) || '（沒有紀錄）'}`)
  return [...lines, `使用者（這一輪）：${clip(turns[turns.length - 1]!.text, TRAIL_ASK)}`].join('\n\n')
}

export const askPrompt = (answer: string, trail = '', lines: { id: string; title: string }[] = []): string =>
  `${ASK_PROMPT}主線清單（id 和標題）：\n${lines.length ? JSON.stringify(lines) : '（沒有）'}\n\n前幾輪的對話（背景）：\n${trail || '（沒有）'}\n\nClaude 最後那則回覆：\n${clip(answer)}`

const str = (value: unknown, limit: number): string => (typeof value === 'string' ? value.trim().slice(0, limit) : '')

const LATER = /^(先不決定|先不要決定|暫不決定|之後再決定|之後再說)[。.]?$/

export const noStop = (text: string): string => text.replace(/。+$/, '')

const asOption = (raw: unknown): { label: string; about: string; good: string; bad: string } | undefined => {
  if (typeof raw === 'string') return raw.trim() && !LATER.test(raw.trim()) ? { label: raw.trim(), about: '', good: '', bad: '' } : undefined
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const label = str(row.label, 60)
  return label && !LATER.test(label) ? { label: noStop(label), about: noStop(str(row.about, 120)), good: noStop(str(row.good, 120)), bad: noStop(str(row.bad, 120)) } : undefined
}

const asQuestion = (raw: unknown, group = '', context = '', thread = ''): Question | undefined => {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const text = str(row.q, 200)
  const rows = (Array.isArray(row.options) ? row.options : []).map(asOption).filter((o): o is NonNullable<typeof o> => o !== undefined).slice(0, OPTION_MAX)
  if (!text || rows.length < 2) return undefined
  const best = typeof row.best === 'number' && Number.isInteger(row.best) && row.best >= 0 && row.best < rows.length ? row.best : -1
  return { text, kind: row.kind === 'many' ? 'many' : 'one', options: rows.map(o => o.label), details: rows.map(({ about, good, bad }) => ({ about, good, bad })), best, group, context, quote: str(row.quote, 400), trail: str(row.trail, 200), thread, ...(row.from === 'warning' ? { from: 'warning' as const } : {}) }
}

export const WARNING_MAX = 2

const capWarnings = () => {
  let seen = 0
  return (q: Question) => q.from !== 'warning' || ++seen <= WARNING_MAX
}

export const parseQuestions = (reply: string): Question[] | undefined => {
  const start = reply.search(/[[{]/)
  const end = Math.max(reply.lastIndexOf(']'), reply.lastIndexOf('}'))
  if (start < 0 || end < start) return undefined
  const body = reply.slice(start, end + 1)
  const parsed = ['', ']}', '}]}', ']}]}', '}]}]}'].reduce<unknown>((found, tail) => {
    if (found !== undefined) return found
    try { return JSON.parse(body + tail) } catch { return undefined }
  }, undefined)
  if (parsed === undefined) return undefined
  if (Array.isArray(parsed)) return parsed.map(row => asQuestion(row)).filter((q): q is Question => q !== undefined).slice(0, QUESTION_MAX)
  const groups = (parsed as { groups?: unknown } | null)?.groups
  if (!Array.isArray(groups)) return undefined
  return groups
    .flatMap(g => {
      const row = (g ?? {}) as Record<string, unknown>
      const name = str(row.name, 30)
      const context = noStop(str(row.context, 200))
      const thread = str(row.thread, 40)
      return (Array.isArray(row.questions) ? row.questions : []).map(q => asQuestion(q, name, context, thread))
    })
    .filter((q): q is Question => q !== undefined)
    .filter(capWarnings())
    .slice(0, QUESTION_MAX)
}

export const RELATED_PROMPT = `下面是 AI 助理 Claude 給使用者的一則回覆、前幾輪的對話（背景），以及從回覆整理出來、等使用者決定的一個問題。把回覆裡跟這個問題有關的資訊整理給使用者，讓他不用回頭翻回覆就能做決定。

用 markdown 寫，依序：
1. 一句話說這題在決定什麼、為什麼現在要決定。
2. 「相關原文」：用引用區塊（每行開頭加 >）逐字摘出回覆裡跟這題有關的段落，可以多段，不要改寫。
3. 「要注意的」：條列回覆提到的影響、前提、跟其他事項的相依關係；沒有就整段省略。
只根據回覆和背景，不要補充回覆沒寫的事。用繁體中文（台灣用語），不要開場白。

`

export const relatedPrompt = (round: Round, q: number): string => {
  const question = round.questions[q]
  const options = question ? question.options.map((o, i) => `${question.best === i ? '✨ ' : ''}${o}`).join(' ／ ') : ''
  return `${RELATED_PROMPT}問題：${question?.text ?? ''}\n選項：${options}\n\n前幾輪的對話（背景）：\n${round.background || '（沒有）'}\n\nClaude 的回覆：\n${round.source}`
}

export const groupsOf = (questions: Question[]): { name: string; context: string; thread: string; at: number[] }[] => {
  const groups: { name: string; context: string; thread: string; at: number[] }[] = []
  questions.forEach((question, q) => {
    const name = question.group ?? ''
    const found = groups.find(g => g.name === name)
    if (found) found.at.push(q)
    else groups.push({ name, context: question.context ?? '', thread: question.thread ?? '', at: [q] })
  })
  return groups
}

export const newRound = (id: string, at: string, source: string, questions: Question[]): Round => ({ id, at, source: clip(source), questions, picked: questions.map(() => []), notes: questions.map(() => ''), skipped: questions.map(() => false), conflicts: [], alt: null, by: 'haiku', reply: '' })

export const togglePick = (round: Round, q: number, o: number): Round => {
  const question = round.questions[q]
  if (!question || o < 0 || o >= question.options.length) return round
  const had = round.picked[q] ?? []
  const now = had.includes(o) ? had.filter(x => x !== o) : question.kind === 'one' ? [o] : [...had, o].sort((a, b) => a - b)
  return { ...round, conflicts: [], picked: round.questions.map((_, i) => (i === q ? now : round.picked[i] ?? [])), skipped: round.questions.map((_, i) => (i === q ? false : isSkipped(round, i))) }
}

export const isSkipped = (round: Round, q: number): boolean => round.skipped?.[q] === true

export const toggleSkip = (round: Round, q: number): Round => {
  if (!round.questions[q]) return round
  const now = !isSkipped(round, q)
  return { ...round, conflicts: [], picked: round.questions.map((_, i) => (i === q && now ? [] : round.picked[i] ?? [])), skipped: round.questions.map((_, i) => (i === q ? now : isSkipped(round, i))) }
}

export const SKIPPED = '先不決定，這件事先擱著'

export const useAlt = (round: Round): Round =>
  round.alt ? { ...newRound(round.id, round.at, round.source, round.alt), source: round.source, background: round.background, alt: round.questions, by: round.by === 'sonnet' ? 'haiku' : 'sonnet' } : round

export const noteOf = (round: Round, q: number): string => (round.notes?.[q] ?? '').trim()

export const withNotes = (round: Round, typed: Record<number, string>): Round => ({ ...round, notes: round.questions.map((_, q) => typed[q] ?? round.notes?.[q] ?? '') })

const answerOf = (round: Round, q: number): string => {
  const picked = (round.picked[q] ?? []).map(o => round.questions[q]!.options[o]).join('、')
  const note = noteOf(round, q)
  if (isSkipped(round, q)) return note ? `${SKIPPED}；我另外寫的：${note}` : SKIPPED
  return picked && note ? `${picked}；我另外寫的：${note}` : picked || (note ? `我自己寫的：${note}` : '')
}

export const answersOf = (round: Round): string[] => round.questions.map((_, q) => answerOf(round, q))

export const decisionsOf = (round: Round): { question: string; answer: string; thread: string; group: string }[] =>
  answersOf(round)
    .map((answer, q) => ({ answer, q }))
    .filter(({ answer, q }) => answer && !isSkipped(round, q))
    .map(({ answer, q }) => ({ question: round.questions[q]!.text, answer, thread: round.questions[q]!.thread ?? '', group: round.questions[q]!.group ?? '' }))

export const pendingOf = (round: Round): { question: string; answer: string; thread: string; group: string }[] =>
  answersOf(round)
    .map((answer, q) => ({ answer, q }))
    .filter(({ answer, q }) => !answer || isSkipped(round, q))
    .map(({ q }) => ({ question: round.questions[q]!.text, answer: '', thread: round.questions[q]!.thread ?? '', group: round.questions[q]!.group ?? '' }))

export const answeredOf = (round: Round): number => answersOf(round).filter(Boolean).length

export const picksText = (round: Round): string =>
  answersOf(round)
    .map((answer, q) => (answer ? `- ${round.questions[q]!.text} → ${answer}` : ''))
    .filter(Boolean)
    .join('\n')

export const COMPOSE_PROMPT = `你要替使用者寫一則回覆給 AI 助理 Claude，並在寫之前檢查使用者的決定有沒有互相矛盾。下面有 Claude 上一則回覆的原文、使用者這一輪對各個待決定事項的選擇，以及同一個 session 先前各輪已經做過的決定。

第一步，找矛盾：
- 這一輪的選擇彼此之間有沒有不能同時成立的。
- 這一輪的選擇有沒有推翻或牴觸先前某一輪的決定。
- 只列真的不能並存的情況。延續、補充、細化先前的決定不算矛盾，「${SKIPPED}」也不算。
- 每個矛盾寫成一行，寫出是哪兩個決定、各自的內容；牽涉到先前的決定時附上它的時間。

第二步，寫回覆：
- 用使用者的口吻、第一人稱、繁體中文（台灣用語），直接對 Claude 說話。
- 每個選擇都要對回 Claude 回覆裡的那件事，寫出具體指的是什麼（檔案、選項名稱、方案內容），讓 Claude 不用猜、不用回頭問。不要用「第 1 題」「這個」「上述」這類代稱。
- 「我自己寫的」「我另外寫的」後面是使用者親手打的字，要照原意完整寫進回覆，跟選項有出入時以使用者打的字為準。
- 標成「${SKIPPED}」的事，要明確告訴 Claude 這件事先擱著、先不要動，等使用者之後再決定。
- 只寫使用者選了或寫了的事。使用者沒表態的事不要提，也不要替使用者做額外的決定或加新的要求。
- 有矛盾時，回覆照這一輪的選擇寫，並明講它取代先前的哪個決定。
- 選擇之間如果有先後或相依關係，照 Claude 回覆的情境排好順序。
- 精簡，條列或短句都可以，不要客套話和開場白。

輸出格式固定如下，兩個標籤都要有；沒有矛盾時 <conflicts> 裡面留空：
<conflicts>
- ……
</conflicts>
<reply>
……
</reply>

Claude 上一則回覆：
`

const PAST_TEXT_LIMIT = 6000

export const pastText = (past: Round[]): string => {
  const lines = past.flatMap(old => answersOf(old).map((answer, q) => (answer ? `- [${old.at.slice(0, 16).replace('T', ' ')}] ${old.questions[q]!.text} → ${answer}` : '')).filter(Boolean))
  const text = lines.join('\n')
  return text.length <= PAST_TEXT_LIMIT ? text : text.slice(-PAST_TEXT_LIMIT)
}

export const composePrompt = (round: Round, past: Round[] = [], extra = ''): string =>
  `${COMPOSE_PROMPT}${round.source}\n\n使用者這一輪的選擇：\n${picksText(round)}${extra.trim() ? `\n\n使用者在主輸入框另外寫的（一起彙整進回覆，跟選項有出入時以這段為準）：\n${extra.trim()}` : ''}\n\n同一個 session 先前各輪的決定（時間為 UTC）：\n${pastText(past.filter(old => old.id !== round.id)) || '（沒有）'}`

const tagged = (text: string, tag: string): string | undefined => new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(text)?.[1]?.trim()

export const parseCompose = (text: string): { conflicts: string[]; reply: string } => {
  const reply = tagged(text, 'reply')
  if (reply === undefined) return { conflicts: [], reply: text.trim() }
  const conflicts = (tagged(text, 'conflicts') ?? '').split('\n').map(line => line.replace(/^[-•*\s]+/, '').trim()).filter(line => line && !/^(無|沒有|none)[。.]?$/i.test(line))
  return { conflicts, reply }
}

export const draftRest = (box: string, before: string): string => (before && box.startsWith(before) ? box.slice(before.length).replace(/^\n+/, '') : box)

export const mergeDraft = (box: string, before: string, now: string): string => {
  const rest = draftRest(box, before)
  return [now, rest].filter(Boolean).join('\n\n')
}

const PAST_MAX = 50
const PAST_SOURCE = 1500

export const archive = (past: Round[], round: Round | null): Round[] =>
  !round || round.questions.length === 0 || past.some(r => r.id === round.id) ? past : [...past, { ...round, source: clip(round.source, PAST_SOURCE), background: '' }].slice(-PAST_MAX)

const optionText = (question: Question, o: number): string => {
  const detail = question.details?.[o]
  const lines = [`   - ${question.best === o ? '✨ ' : ''}${question.options[o]}${detail?.about ? `：${detail.about}` : ''}`]
  if (detail?.good) lines.push(`     😃 ${detail.good}`)
  if (detail?.bad) lines.push(`     😖 ${detail.bad}`)
  return lines.join('\n')
}

const setText = (questions: Question[]): string =>
  questions.length
    ? questions
        .map((q, i) => [`${i + 1}. ${q.group ? `［${q.group}］` : ''}${q.text}${q.kind === 'many' ? '（可複選）' : ''}`, ...(q.quote ? [`   原文：${q.quote}`] : []), ...(q.trail ? [`   前幾輪：${q.trail}`] : []), ...q.options.map((_, o) => optionText(q, o))].join('\n'))
        .join('\n')
    : '（沒有出題）'

export const abText = (round: Round, sessionId: string): string => {
  const first = round.by === 'sonnet' ? 'Sonnet' : 'Haiku'
  const second = round.by === 'sonnet' ? 'Haiku' : 'Sonnet'
  return [
    `Decide 出題 A/B 對照`,
    `session ID：${sessionId}`,
    `回覆時間：${round.at}`,
    '',
    '## Claude 的原始回覆（最後一段文字）',
    round.source,
    '',
    `## ${first} 出的題目（${round.questions.length} 題）`,
    setText(round.questions),
    '',
    `## ${second} 出的題目（${round.alt?.length ?? 0} 題）`,
    round.alt ? setText(round.alt) : '（還沒出題）',
  ].join('\n')
}
