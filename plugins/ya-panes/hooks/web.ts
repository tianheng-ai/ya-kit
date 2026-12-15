import type { Thread } from '../types'

// The web page reads a SQLite copy of every session's threads. The mod writes it with the sqlite3 CLI;
// these pure functions build the SQL. The server in ../server reads the same tables.

export type WebSession = { id: string; group: string; dir: string; workspace: string; surface: string; list: Thread[] }
export type Shelf = { session: string; list: Thread[]; group: string; isLive: boolean }

export const SQLITE = '/usr/bin/sqlite3'

// Bump when the tables change: the mod then writes a fresh file (and imports every session into it),
// and /session-panes web restarts a server that reads an older one.
export const WEB_VERSION = 2

export const webDbPath = (home: string) => `${home}/.claude/handoff/web-${WEB_VERSION}.sqlite`

const TURNS_KEPT = 5

// How a thread was born: its own record if it has one ('born'); else, for threads from before that,
// its earliest kept question, which is the first one ('turn') unless older turns were already dropped ('lost').
export const bornRow = (t: Thread): [string, string, string, string, string] => {
  if (t.born) return ['born', t.born.at, t.born.asked, t.born.via, t.born.item]
  const n = t.turns.findIndex(x => x.asked.trim())
  const first = t.turns[n]
  if (!first) return ['', '', '', '', '']
  return [t.turns.length >= TURNS_KEPT ? 'lost' : 'turn', first.at, first.asked, '', '']
}

export const sqlText = (s: string) => `'${s.replace(/\u0000/g, '').replace(/'/g, "''")}'`

export const nameOfGroup = (group: string): string => {
  const path = group.replace(/^(git|dir):/, '').replace(/\/\.git\/?$/, '').replace(/\/+$/, '')
  return path.split('/').pop() ?? ''
}

export const stampOf = (list: Thread[]): string => {
  let latest = ''
  const see = (at: string | undefined) => { if (at && at > latest) latest = at }
  for (const t of list) {
    see(t.at)
    see(t.movedAt)
    for (const i of t.items) { see(i.at); see(i.later?.at) }
  }
  return latest
}

export const WEB_SCHEMA = `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, project TEXT, grp TEXT, dir TEXT, workspace TEXT, surface TEXT, stamp TEXT, written_at TEXT);
CREATE TABLE IF NOT EXISTS threads (session TEXT, id TEXT, title TEXT, parent TEXT, is_done INTEGER, at TEXT, moved_at TEXT, shared TEXT, handoff TEXT, pos INTEGER, since TEXT, sources TEXT, born_kind TEXT, born_at TEXT, born_asked TEXT, born_via TEXT, born_item TEXT, PRIMARY KEY (session, id));
CREATE TABLE IF NOT EXISTS items (session TEXT, thread TEXT, id TEXT, pos INTEGER, text TEXT, answer TEXT, is_done INTEGER, at TEXT, source TEXT, later_when TEXT, later_at TEXT, branch TEXT, PRIMARY KEY (session, thread, id));
CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(session UNINDEXED, thread UNINDEXED, item UNINDEXED, text, answer, tokenize = 'trigram');`

const row = (values: (string | number)[]) => `(${values.map(v => (typeof v === 'number' ? String(v) : sqlText(v))).join(', ')})`

export const sessionSql = (s: WebSession, at: string): string => {
  const id = sqlText(s.id)
  const lines = [
    `DELETE FROM items WHERE session = ${id};`,
    `DELETE FROM items_fts WHERE session = ${id};`,
    `DELETE FROM threads WHERE session = ${id};`,
    `INSERT OR REPLACE INTO sessions (id, project, grp, dir, workspace, surface, stamp, written_at) VALUES ${row([s.id, nameOfGroup(s.group), s.group, s.dir, s.workspace, s.surface, stampOf(s.list), at])};`,
  ]
  s.list.forEach((t, n) => {
    lines.push(`INSERT INTO threads (session, id, title, parent, is_done, at, moved_at, shared, handoff, pos, since, sources, born_kind, born_at, born_asked, born_via, born_item) VALUES ${row([s.id, t.id, t.title, t.parent, t.isDone ? 1 : 0, t.at, t.movedAt ?? '', t.shared ?? '', t.handoff ?? '', n, t.since ?? '', (t.sources ?? []).join('\n'), ...bornRow(t)])};`)
    t.items.forEach((i, k) => {
      lines.push(`INSERT INTO items (session, thread, id, pos, text, answer, is_done, at, source, later_when, later_at, branch) VALUES ${row([s.id, t.id, i.id, k, i.text, i.answer, i.isDone ? 1 : 0, i.at, i.from, i.later?.when ?? '', i.later?.at ?? '', i.branch?.name ?? ''])};`)
      lines.push(`INSERT INTO items_fts (session, thread, item, text, answer) VALUES ${row([s.id, t.id, i.id, i.text, i.answer])};`)
    })
  })
  return lines.join('\n')
}

export const writeSql = (sessions: WebSession[], at: string): string =>
  ['PRAGMA busy_timeout = 5000;', 'PRAGMA journal_mode = WAL;', WEB_SCHEMA, 'BEGIN IMMEDIATE;', ...sessions.map(s => sessionSql(s, at)), 'COMMIT;', ''].join('\n')

export const STAMPS_SQL = `PRAGMA busy_timeout = 5000;\n${WEB_SCHEMA}\nSELECT id || char(9) || ifnull(stamp, '') FROM sessions;\n`

export const parseStamps = (stdout: string): Record<string, string> => {
  const found: Record<string, string> = {}
  for (const line of stdout.split('\n')) {
    const tab = line.indexOf('\t')
    if (tab > 0) found[line.slice(0, tab)] = line.slice(tab + 1)
  }
  return found
}

// A closed session is written when its stamp moved; an open one only when the database has nothing of it yet,
// since its own mod writes it from memory, which may be newer than the store.
export const importable = (shelves: Shelf[], stamps: Record<string, string>, me: string): WebSession[] =>
  shelves
    .filter(s => s.session !== me && (s.isLive ? stamps[s.session] === undefined : stamps[s.session] !== stampOf(s.list)))
    .map(s => ({ id: s.session, group: s.group, dir: '', workspace: '', surface: '', list: s.list }))

// /session-panes web runs this: start the page server unless the current one is up, then open the page.
// An older server of ours (it answers /api/overview but names another version or install) is stopped first; anything else on the port is left alone.
// Arguments: server.mjs, port, log file, version, the command that opens the page.
export const START_WEB = ['/bin/sh', '-c', String.raw`srv="$1"; port="$2"; log="$3"; ver="$4"; opener="$5"; url="http://127.0.0.1:$port/"
get() { curl -fs --max-time 1 "$url$1"; }
me="$ver $(cd "$(dirname "$srv")" && pwd -P)/$(basename "$srv")"
up() { [ "$(get api/version)" = "$me" ]; }
if ! up; then
  if get api/overview | grep -q '"sessions"'; then
    pids=$(lsof -nP -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null)
    [ -n "$pids" ] && kill $pids
    i=0; while [ $i -lt 40 ] && curl -s -o /dev/null --max-time 1 "$url"; do sleep 0.25; i=$((i+1)); done
  fi
  dir=$(dirname "$log"); rm -f "$dir/web.sqlite" "$dir/web.sqlite-wal" "$dir/web.sqlite-shm"
  node=$(command -v node || echo /opt/homebrew/bin/node)
  HANDOFF_WEB_PORT="$port" HANDOFF_WEB_LOG="$log" "$node" "$srv" --detach </dev/null >/dev/null 2>&1
  i=0; while [ $i -lt 40 ] && ! up; do sleep 0.25; i=$((i+1)); done
  up || { echo "server did not start, see $log" >&2; exit 1; }
fi
"$opener" "$url"; echo "$url"`, 'sh'] as const
