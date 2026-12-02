import { useEffect, useRef, useState } from 'react'
import { createGameMusic } from '../lib/gameMusic.ts'
import { useDraft } from '../lib/drafts.ts'
import { gameMusicActive } from '../shared/music.ts'
import type { RoomRow } from '../shared/types.ts'

export function GameMusic({ room }: { room: RoomRow }) {
  const engine = useRef<ReturnType<typeof createGameMusic> | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [volume, setVolume] = useDraft('hwm.game.music.volume.v1', 0.12)
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  const active = gameMusicActive(room)
  const volumeRef = useRef(volume)
  volumeRef.current = volume
  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])
  useEffect(() => {
    let cancelled = false
    if (enabled && active && visible && engine.current) {
      void engine.current
        .start(volumeRef.current)
        .then((started) => {
          if (!cancelled) setPlaying(started)
        })
        .catch(() => {
          if (!cancelled) {
            setPlaying(false)
            setError('Tap music again to enable audio in this browser.')
          }
        })
    } else {
      engine.current?.stop()
      setPlaying(false)
    }
    return () => {
      cancelled = true
      engine.current?.stop()
    }
  }, [enabled, active, visible])
  useEffect(() => {
    engine.current?.setVolume(volume)
  }, [volume])
  useEffect(
    () => () => {
      engine.current?.dispose()
      engine.current = null
    },
    [],
  )
  const toggle = async () => {
    if (busy) return
    if (enabled) {
      setEnabled(false)
      engine.current?.stop()
      setError('')
      return
    }
    setBusy(true)
    setError('')
    try {
      engine.current ??= createGameMusic()
      await engine.current.unlock()
      setEnabled(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not start game music.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <aside className="game-music" aria-label="Game music" data-playing={playing}>
      <button className="music-toggle" aria-pressed={enabled} disabled={busy} onClick={() => void toggle()}>
        {enabled ? 'Music on · Mute' : 'Music off · Play'}
      </button>
      {enabled && (
        <>
          <label className="music-volume">
            Volume
            <input
              type="range"
              min={0}
              max={30}
              value={Math.round(volume * 100)}
              onChange={(event) => setVolume(Number(event.target.value) / 100)}
            />
          </label>
          <span className="music-status" role="status">
            {playing ? 'Playing' : 'Paused for this screen'}
          </span>
        </>
      )}
      {error && (
        <span className="music-error" role="alert">
          {error}
        </span>
      )}
    </aside>
  )
}
