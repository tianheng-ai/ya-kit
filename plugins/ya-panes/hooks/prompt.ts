import type { PromptReview, ReviewModel, ReviewQuestion } from '../types'

export const PROMPT = 'prompt'
export const PROMPT_TITLE = 'Prompt'

const DRAFT_LIMIT = 8000
const QUESTION_MAX = 5
const OPTION_MAX = 4

const BACKGROUND_TURNS = 3
const ASK_LIMIT = 600
const WORK_LIMIT = 1200
const LAST_WORK_LIMIT = 4000

// One earlier prompt as History keeps it: a line on what was asked, and one on what Claude did, when Haiku has written them.
export type EarlierTurn = { at: string; text: string; summary?: string; work?: string }

const FIRST_LIMIT = 600
const EARLIER_LINE = 60
const EARLIER_WORK = 160
const EARLIER_LIMIT = 6000

const clock = (at: string): string => {
  const d = new Date(at)
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} `
}

const oneLine = (text: string, limit: number): string => {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length <= limit ? flat : `${flat.slice(0, limit)}…`
}

// The whole session before the recent turns, one line a prompt: the first prompt in full, as it says what the session is
// for, and when the lines run long, the middle ones are left out, never the first or the newest.
export const earlierBackground = (earlier: EarlierTurn[]): string => {
  if (!earlier.length) return ''
  const [first, ...rest] = earlier
  const head = `- ${clock(first!.at)}第一則提問：${clip(first!.text.trim(), FIRST_LIMIT)}${first!.work ? `\n  → ${oneLine(first!.work, EARLIER_WORK)}` : ''}`
  const lines = rest.map(t => `- ${clock(t.at)}${oneLine(t.summary || t.text, EARLIER_LINE)}${t.work ? ` → ${oneLine(t.work, EARLIER_WORK)}` : ''}`)
  // Leave out `drop` lines from the middle: a third of what stays is the oldest, the rest the newest.
  const keep = (drop: number): string[] => {
    const stays = lines.length - drop
    const old = Math.floor(stays / 3)
    const middle = drop ? [`- …（中間省略 ${drop} 則）`] : []
    return [...lines.slice(0, old), ...middle, ...lines.slice(lines.length - (stays - old))]
  }
  let drop = 0
  while (drop < lines.length && head.length + keep(drop).join('\n').length > EARLIER_LIMIT) drop += 1
  const body = keep(drop)
  return [head, ...body].join('\n')
}

// The turns before the draft, with Claude's reply to each: the draft has not been sent, so the last turn's reply is the
// one it answers, and it gets the most room. Earlier prompts, when given, come first as one line each.
export const draftBackground = (turns: { text: string; work: string }[], earlier: EarlierTurn[] = []): string => {
  const recent = turns
    .slice(-BACKGROUND_TURNS)
    .map((t, n, list) => `使用者：${clip(t.text, ASK_LIMIT)}\nClaude：${clip(t.work, n === list.length - 1 ? LAST_WORK_LIMIT : WORK_LIMIT) || '（沒有紀錄）'}`)
    .join('\n\n')
  const before = earlierBackground(earlier)
  return before ? `【這個 session 更早的提問，由舊到新；→ 後面是 Claude 做了什麼】\n${before}\n\n【最近幾輪的完整對話】\n${recent}` : recent
}

export const MODEL_NAMES: Record<ReviewModel, string> = { opus: 'Opus', sonnet: 'Sonnet' }

const clip = (text: string, limit: number): string =>
  text.length <= limit ? text : `${text.slice(0, limit / 2)}\n…\n${text.slice(-limit / 2)}`

// The checklist the reviewer applies. Each rule names where it comes from, checked on 2026-12-06:
// Claude Code best practices (code.claude.com/docs/en/best-practices), Eric S. Raymond's 提問的智慧
// (ryanhanwu/How-To-Ask-Questions-The-Smart-Way), the prompting guide's tips (promptingguide.ai/introduction/tips),
// Anthropic's prompt engineering tutorial (anthropics/prompt-eng-interactive-tutorial, chapter 2 Being Clear and Direct).
export const RULES = `1. 目標和完成標準：要做到什麼、怎樣算完成（例如測試要過、畫面要出現什麼）。只說「修好」「弄一下」不夠。
2. 要回答還是要動手：使用者要的是解釋、評估、建議，還是直接改檔案。看不出來就要問。
3. 範圍：指的是哪個檔案、哪個分頁、哪個功能、哪台電腦。「這裡」「那個」「它」對不到東西時要問。
4. 現象和證據：問題類的提問要有實際看到的現象（錯誤訊息、畫面、實際和預期的差別）和試過什麼，而不是只有猜測的原因。
5. 驗證方式：Claude 做完要怎麼確認是對的（跑哪個測試、看哪個畫面）。只在要動手改東西時才需要。
6. 限制和偏好：哪些不要動、要沿用哪個既有做法、有沒有不想要的方案。
7. 代稱和模糊字眼：「這兩個問題」「照原計畫」「短一點」這類，Claude 對不到就會猜。
8. 一則塞好幾件事：要標出順序，或哪些先做、哪些之後再說。`

export const REVIEW_PROMPT = `你是幫使用者把提問改得更清楚的助手。使用者在 Claude Code（一個能讀寫程式碼和檔案的 AI 助理）的輸入框打了一則草稿，還沒送出。找出這則草稿裡會讓 Claude 誤解、猜錯或得回頭追問的地方。

檢查清單：
${RULES}

怎麼判斷：
- 前幾輪的對話是背景，最後一段是 Claude 剛給的回覆，草稿通常就是在回它。草稿裡的代稱如果在前幾輪對得到（例如「第 2 點」就是 Claude 最後那則回覆的第 2 點），就不算問題。
- 背景可能分兩段：「更早的提問」是整個 session 的來龍去脈，每則只有一行摘要；「最近幾輪」是完整對話。代稱在最近幾輪對不到時，到更早的提問裡找，找得到就不算問題。兩段都對不到才出題，不要把它當成最近幾輪裡看起來像的東西。
- 只抓使用者才知道的事。Claude 讀 repo 就查得到的事（程式碼在哪、用什麼語言）不要問。
- 草稿已經夠清楚就不要硬挑毛病；短的提問（例如「繼續」「好」「跑測試」）在背景下意思清楚就是好提問。
- 草稿在回應 Claude 最後那則回覆的提議或問題（例如「好，照這樣改」「抽 20 筆給我看」「做成 artifact」），回覆裡已經講了要怎麼做，就算清楚，不要再問細節（要放哪些內容、新開還是更新、格式），那些 Claude 照回覆的做法就好。
- 出題的判準：想像使用者選不同的選項，Claude 接下來的做法會不會明顯不一樣？不會就不出題。Claude 照常理就會做對的事（例如回答要用中文、做完要回報）也不出題。
- Claude 最後那則回覆問了好幾件事，草稿只回了其中幾件時，在 issues 寫出漏了哪件，並出一題問那件怎麼決定。
- 大部分草稿是 0～2 題；出到 3 題以上，先確認每題都過得了上面的判準。
- 不要建議加角色扮演、「請一步一步想」、客套話這類對 Claude Code 沒幫助的東西。

輸出：
- issues：草稿的問題，每條一句話，寫出是哪段文字、為什麼會被誤解，不超過 60 個字。最多 5 條，沒有就是空陣列。
- questions：要使用者補充或決定的事，整理成選擇題，最多 ${QUESTION_MAX} 題。只有改寫時需要使用者的答案才出題；改寫者自己能判斷的不出題。
  - q 是完整的問句，結尾用問號，單獨看也懂，不超過 60 個字。
  - kind 是 "one"（只能選一個）或 "many"（可以選好幾個）。
  - why 用一句話說為什麼要問（對應清單的哪一條），不超過 40 個字。
  - options 是 2 到 ${OPTION_MAX} 個選項，每個有 label（不超過 24 個字）和 about（選這個改寫會怎麼寫，不超過 40 個字）。從草稿和背景推得出的可能答案優先；要使用者自己填的（例如錯誤訊息、檔名），放一個「我在下面寫」的選項。
  - best 是你覺得最可能的選項位置（從 0 算起），看不出來就填 -1。
- verdict：一句話總評，不超過 40 個字。

用繁體中文（台灣用語）。只輸出 JSON，不要其他文字，格式：
{"verdict":"……","issues":["……"],"questions":[{"q":"……？","kind":"one","why":"……","best":0,"options":[{"label":"……","about":"……"}]}]}

`

export const reviewPrompt = (draft: string, background = ''): string =>
  `${REVIEW_PROMPT}前幾輪的對話（背景）：\n${background || '（沒有）'}\n\n使用者的草稿：\n${clip(draft, DRAFT_LIMIT)}`

const str = (value: unknown, limit: number): string => (typeof value === 'string' ? value.trim().slice(0, limit) : '')

const jsonOf = (text: string): unknown => {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return undefined
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return undefined
  }
}

const asQuestion = (raw: unknown): ReviewQuestion | undefined => {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const text = str(row.q, 200)
  const options = (Array.isArray(row.options) ? row.options : [])
    .map(o => (typeof o === 'string' ? { label: o.trim(), about: '' } : o && typeof o === 'object' ? { label: str((o as Record<string, unknown>).label, 60), about: str((o as Record<string, unknown>).about, 120) } : { label: '', about: '' }))
    .filter(o => o.label)
    .slice(0, OPTION_MAX)
  if (!text || options.length < 2) return undefined
  const best = typeof row.best === 'number' && Number.isInteger(row.best) && row.best >= 0 && row.best < options.length ? row.best : -1
  return { text, kind: row.kind === 'many' ? 'many' : 'one', why: str(row.why, 120), options, best }
}

export type ParsedReview = Pick<PromptReview, 'verdict' | 'issues' | 'questions'>

export const parseReview = (text: string): ParsedReview | undefined => {
  const raw = jsonOf(text)
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const issues = (Array.isArray(row.issues) ? row.issues : []).map(x => str(x, 200)).filter(Boolean).slice(0, 5)
  const questions = (Array.isArray(row.questions) ? row.questions : []).map(asQuestion).filter((q): q is ReviewQuestion => q !== undefined).slice(0, QUESTION_MAX)
  const verdict = str(row.verdict, 120)
  if (!verdict && !issues.length && !questions.length) return undefined
  return { verdict, issues, questions }
}

export const newReview = (model: ReviewModel, draft: string, at: string, parsed: ParsedReview, background = ''): PromptReview => ({
  model,
  draft,
  at,
  background,
  ...parsed,
  picked: parsed.questions.map(() => []),
  notes: parsed.questions.map(() => ''),
})

export const pickOption = (review: PromptReview, q: number, o: number): PromptReview => {
  const question = review.questions[q]
  if (!question || !question.options[o]) return review
  const was = review.picked[q] ?? []
  const next = question.kind === 'one' ? (was.includes(o) ? [] : [o]) : was.includes(o) ? was.filter(x => x !== o) : [...was, o].sort((a, b) => a - b)
  return { ...review, picked: review.questions.map((_, n) => (n === q ? next : review.picked[n] ?? [])) }
}

export const withNote = (review: PromptReview, q: number, note: string): PromptReview =>
  review.questions[q] ? { ...review, notes: review.questions.map((_, n) => (n === q ? note : review.notes[n] ?? '')) } : review

export const answersText = (review: PromptReview): string =>
  review.questions
    .map((question, q) => {
      const picks = (review.picked[q] ?? []).map(o => question.options[o]?.label ?? '').filter(Boolean)
      const note = (review.notes[q] ?? '').trim()
      const said = [picks.join('、'), note].filter(Boolean).join('；')
      return said ? `- ${question.text} → ${said}` : ''
    })
    .filter(Boolean)
    .join('\n')

export const answeredCount = (review: PromptReview): number =>
  review.questions.filter((_, q) => (review.picked[q] ?? []).length > 0 || (review.notes[q] ?? '').trim() !== '').length

export const REWRITE_PROMPT = `把使用者在 Claude Code 輸入框打的草稿改寫得更清楚，讓 Claude 不用猜、不用回頭追問。

規則：
- 保留使用者的意思、語氣和用字習慣，用第一人稱，寫給 Claude 看。不要加客套話、角色扮演、「請一步一步想」。
- 只用草稿、使用者的回答和前幾輪背景裡有的資訊；沒有的事不要自己補，也不要替使用者做決定。沒回答的問題，就照草稿原本的意思寫，不要硬加。
- 把代稱換成明確的名稱：背景（更早的提問或最近幾輪）裡確定對得到才換；對不到或不確定就保留原字，不要換成最近幾輪裡看起來像的東西。目標、範圍、限制、怎樣算完成，有資訊就寫清楚。
- 草稿本來就短又清楚的部分不要拉長。背景裡的檔名、數字、網址，只在用來取代代稱時才寫進去，不要把背景裡的細節整段搬進來。有好幾件事時才用條列。
- 草稿裡的程式碼、指令、路徑、錯誤訊息照原樣保留。
- 用繁體中文（台灣用語），草稿裡的英文術語照原樣。

把改寫後的提問放在 <rewrite> 和 </rewrite> 之間，標籤外面不要有任何文字；標籤裡面只有提問本身，不要前言、說明或引號。

`

export const rewritePrompt = (review: PromptReview, draft: string): string =>
  `${REWRITE_PROMPT}前幾輪的對話（背景）：\n${review.background || '（沒有）'}\n\n檢查找到的問題：\n${review.issues.length ? review.issues.map(x => `- ${x}`).join('\n') : '（沒有）'}\n\n使用者對問題的回答：\n${answersText(review) || '（沒有回答）'}\n\n使用者的草稿：\n${clip(draft, DRAFT_LIMIT)}`

// The rewrite sits between <rewrite> tags; text outside them (notes, stray tags the model leaks) is dropped. A reply
// without the tags counts as no rewrite, so nothing half-baked lands in the prompt box.
export const cleanRewrite = (text: string): string => {
  const tagged = /<rewrite>([\s\S]*?)(?:<\/rewrite>|$)/.exec(text)
  if (!tagged) return ''
  const inner = tagged[1]!.trim()
  const fenced = /^```[\w-]*\n([\s\S]*?)\n```$/.exec(inner)
  return (fenced ? fenced[1]! : inner).trim()
}
