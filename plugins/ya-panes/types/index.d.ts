export type Prompt = { uuid: string; text: string; at: string; work: string }
export type Made = { url: string; at: string; about: string }
export type ItemBranch = { name: string; commit: string }
export type ThreadItem = { id: string; text: string; isDone: boolean; answer: string; at: string; from: '' | 'decide' | 'chat' | 'me' | 'review'; later?: { when: string; at: string }; branch?: ItemBranch; by?: string }
export type ThreadTurn = { asked: string; answer: string; at: string }
export type Earlier = { session: string; at: string; isLive: boolean; threads: Thread[]; others?: Thread[] }
// How a thread came to be, written once when it is made: the question asked then, and the item of its parent it grew from.
export type ThreadBorn = { at: string; asked: string; via: 'chat' | 'decide' | 'gathered'; item: string; itemId: string }
export type Thread = { id: string; title: string; parent: string; items: ThreadItem[]; isDone: boolean; at: string; since: string; split: string; turns: ThreadTurn[]; movedAt: string; origin?: string; sources?: string[]; shared?: string; worktree?: Worktree; handoff?: string; docs?: string[]; born?: ThreadBorn }
export type Worktree = { root: string; dir: string; branch: string; base: string }
export type TreeState = { exists: boolean; hasBranch: boolean; isMerged: boolean }
export type OpKind = 'seed' | 'add' | 'check' | 'uncheck' | 'later' | 'unlater' | 'move' | 'unmove' | 'done' | 'undone' | 'resolve' | 'ask' | 'doc' | 'undoc'

export type ThreadOp = {
  n: number
  session: string
  at: string
  seen: Record<string, number>
  kind: OpKind
  item?: string
  text?: string
  answer?: string
  from?: ThreadItem['from']
  when?: string
  isDone?: boolean
  items?: ThreadItem[]
  of?: string[]
  why?: string
  options?: Outcome[]
}

export type Outcome = { label: string; isDone: boolean; answer?: string; when?: string }

export type Conflict = { item: string; ops: [ThreadOp, ThreadOp] }
export type Resolved = { item: string; why: string; session: string; at: string; ref: string; of: string[]; isMine: boolean }
export type Ask = { item: string; of: string[]; why: string; options: Outcome[]; ref: string }

export type ThreadMarks = { moved: Record<string, string>; done: Record<string, string>; conflicts: Conflict[]; resolved: Resolved[]; asks: Ask[] }
export type OptionDetail = { about: string; good: string; bad: string }
export type Question = { text: string; kind: 'one' | 'many'; options: string[]; details?: OptionDetail[]; best?: number; group?: string; context?: string; quote?: string; trail?: string; thread?: string; from?: 'warning' }
export type Round = { id: string; at: string; source: string; questions: Question[]; picked: number[][]; notes: string[]; skipped: boolean[]; conflicts: string[]; alt: Question[] | null; by: 'haiku' | 'sonnet'; reply: string; background?: string; related?: Record<string, string> }
export type ReviewModel = 'opus' | 'sonnet'
export type ReviewQuestion = { text: string; kind: 'one' | 'many'; why: string; options: { label: string; about: string }[]; best: number }
// One model's review of the prompt box draft, with the person's picks and notes; rewrite is what was put back in the box.
export type PromptReview = { model: ReviewModel; draft: string; at: string; background: string; verdict: string; issues: string[]; questions: ReviewQuestion[]; picked: number[][]; notes: string[]; rewrite?: string }
export type PromptReviews = { draft: string; showing: ReviewModel; by: Partial<Record<ReviewModel, PromptReview>> }

declare module 'claude-code' {
  interface EngineInterface {
    prismantis: {
      markdown: (args: { surface: RenderSurface; text: string; columns: number }) => Promise<RenderElement | undefined>
    }
  }
  interface PluginState {
    'ya-panes': {
      prompts: Shaped<Prompt[]>
      summaries: Shaped<Record<string, string>>
      works: Shaped<Record<string, string>>
      open: Shaped<string[]>
      artifacts: Shaped<Made[]>
      artifactNames: Shaped<Record<string, string>>
      markdowns: Shaped<Made[]>
      pdfs: Shaped<Made[]>
      projectArtifacts: Shaped<Made[]>
      projectMarkdowns: Shaped<Made[]>
      projectPdfs: Shaped<Made[]>
      closedSections: Shaped<string[]>
      recap: Shaped<string>
      recapOpen: Shaped<boolean>
      round: Shaped<Round | null>
      decideBusy: Shaped<string>
      pastRounds: Shaped<Round[]>
      openPast: Shaped<string[]>
      pastOpen: Shaped<boolean>
      openDays: Shaped<string[]>
      openGroups: Shaped<string[]>
      openBits: Shaped<string[]>
      threads: Shaped<Thread[]>
      treeStates: Shaped<Record<string, TreeState>>
      threadMeta: Shaped<{ earlier: Earlier[]; note: string; also: Record<string, string[]>; elsewhere: Record<string, string> }>
      threadMarks: Shaped<Record<string, ThreadMarks>>
      currentThread: Shaped<string>
      threadBusy: Shaped<boolean>
      openThreads: Shaped<string[]>
      noteBusy: Shaped<boolean>
      lastAsk: Shaped<{ id: string; answer: string } | null>
      promptReviews: Shaped<PromptReviews | null>
      promptBusy: Shaped<string>
    }
  }
}
