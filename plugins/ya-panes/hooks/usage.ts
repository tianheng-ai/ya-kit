export const LOG_DIR = '.claude/usage-log'

export const monthOf = (iso: string): string => `${iso.slice(0, 7)}.jsonl`

export const fingerprint = (text: string): string => {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

export type Base = { ts: string; session: string; turn: string; machine: string; project: string }

export const lineOf = (base: Base, kind: string, fields: Record<string, unknown>): string => JSON.stringify({ ts: base.ts, kind, session: base.session, turn: base.turn, machine: base.machine, project: base.project, ...fields }) + '\n'

export const APPEND = ['/bin/sh', '-c', 'mkdir -p "$1" && cat >> "$2"', 'sh'] as const

export const changedShare = (before: string, after: string): number => {
  const longest = Math.max(before.length, after.length)
  if (!longest) return 0
  let head = 0
  while (head < before.length && head < after.length && before[head] === after[head]) head++
  let tail = 0
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++
  return Math.round((1 - (head + tail) / longest) * 100) / 100
}
