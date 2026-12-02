export interface SaveFailure {
  message: string
  code?: string
  details?: string | null
  hint?: string | null
}
export class GameSaveError extends Error {
  code?: string
  details?: string | null
  hint?: string | null
  constructor(error: SaveFailure) {
    super(error.message)
    this.name = 'GameSaveError'
    this.code = error.code
    this.details = error.details
    this.hint = error.hint
  }
}
export function saveError(error: unknown): string {
  const value = error && typeof error === 'object' ? (error as Partial<SaveFailure>) : {}
  const text = typeof value.message === 'string' ? value.message : 'Check your connection and try again.'
  const code = typeof value.code === 'string' ? value.code : ''
  if (code === '42501' || /permission denied|row.level security|violates.*policy/i.test(text))
    return 'The game server refused this save. Your draft is kept on this browser. Ask the host to check the project permissions.'
  const missing =
    code === '42703' ||
    code === 'PGRST204' ||
    /does not exist|could not find.*column|schema cache/i.test(text)
  if (missing && /\b(?:voice_answers|quiz_round)\b/i.test(text)) {
    const column = /\bquiz_round\b/i.test(text) ? 'quiz_round' : 'voice_answers'
    return `The server cannot find players.${column}. The Supabase owner needs to apply the existing quiz migration (20261113012216_quiz_variety.sql) and refresh the API schema. Your draft is kept on this browser.`
  }
  if (missing && /\b(?:title|description)\b/i.test(text))
    return 'The server is missing the room setup fields. Ask the Supabase owner to check 20261116004911_room_community.sql and refresh the API schema. Your draft is kept on this browser.'
  if (missing && /column|schema cache/i.test(text))
    return 'The game server has a schema mismatch. Ask the owner to check the failed request and the deployed database. Your draft is kept on this browser.'
  return text
}
