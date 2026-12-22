import type { PanelAction, PanelLoad, SqlDatabase } from '@hark/sdk'

// The card this run asked for: create_card and get_card set it, and load,
// which runs right after the action, answers with that one card only.
// Load never lists cards, so a card is only reachable by its id.
let requested: string | null = null

const ID = /^[A-Za-z0-9]{8,32}$/
const TONES = ['', 'Sweet', 'Funny', 'Sincere']
const MAX_PHOTO = 450_000
const MAX_TOTAL = 1_500_000

type Row = {
  id: string
  to_name: string
  from_name: string
  what: string
  tone: string
  memories: string
  promises: string
  letter: string
  created_at: string
}

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function cardOf(row: Row) {
  return {
    id: row.id,
    to: row.to_name,
    from: row.from_name,
    what: row.what,
    tone: row.tone,
    memories: JSON.parse(row.memories),
    promises: JSON.parse(row.promises),
    letter: row.letter,
    created: row.created_at,
  }
}

export const load: PanelLoad = (db: SqlDatabase) => {
  if (!requested) return { requested: null, card: null }
  const row = db.get<Row>('SELECT * FROM cards WHERE id = ?', requested)
  return { requested, card: row ? cardOf(row) : null }
}

const create_card: PanelAction = (db, input, hark) => {
  const i = (input ?? {}) as Record<string, unknown>
  const id = typeof i.id === 'string' ? i.id : ''
  if (!ID.test(id)) hark.run.refuse('Something went wrong making your link. Please try again.')
  const to = str(i.to, 40)
  if (!to) hark.run.refuse('Add their first name before making a link.')
  const tone = TONES.includes(String(i.tone ?? '')) ? String(i.tone ?? '') : ''
  const memories = (Array.isArray(i.memories) ? i.memories : []).slice(0, 5).map((m) => {
    const o = (m ?? {}) as Record<string, unknown>
    let photo = typeof o.photo === 'string' ? o.photo : ''
    if (photo && !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(photo)) photo = ''
    if (photo.length > MAX_PHOTO) hark.run.refuse('One of your photos is too large. Please remove a photo and try again.')
    return { text: str(o.text, 140), photo }
  }).filter((m) => m.text || m.photo)
  const promises = (Array.isArray(i.promises) ? i.promises : []).slice(0, 5).map((p) => str(p, 100)).filter(Boolean)
  const memJson = JSON.stringify(memories)
  if (memJson.length > MAX_TOTAL) hark.run.refuse('This card is a little too big to send. Please remove a photo and try again.')
  db.run(
    `INSERT OR IGNORE INTO cards (id, to_name, from_name, what, tone, memories, promises, letter, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, to, str(i.from, 40), str(i.what, 240), tone, memJson, JSON.stringify(promises), str(i.letter, 3000),
    new Date().toISOString(),
  )
  requested = id
}

const get_card: PanelAction = (_db, input) => {
  const i = (input ?? {}) as Record<string, unknown>
  const id = typeof i.id === 'string' ? i.id : ''
  requested = ID.test(id) ? id : '-'
}

export const actions = { create_card, get_card }
