/** Original synthesized instrumental loop. No remote audio files or third-party recording. */
export function createGameMusic() {
  const Audio =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Audio) throw new Error('Game music is not supported by this browser.')
  const context = new Audio()
  const master = context.createGain()
  master.gain.value = 0
  master.connect(context.destination)
  const voices = new Set<OscillatorNode>()
  let timer: ReturnType<typeof setInterval> | null = null
  let nextAt = 0
  let step = 0
  let generation = 0
  let disposed = false
  let wanted = false
  const melody = [60, 64, 67, 71, 69, 67, 64, 62, 60, 64, 69, 72, 71, 67, 64, 62]
  const frequency = (note: number) => 440 * 2 ** ((note - 69) / 12)
  const note = (midi: number, at: number, length: number, volume: number, type: OscillatorType) => {
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    oscillator.type = type
    oscillator.frequency.value = frequency(midi)
    envelope.gain.setValueAtTime(0, at)
    envelope.gain.linearRampToValueAtTime(volume, at + 0.012)
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length)
    oscillator.connect(envelope)
    envelope.connect(master)
    voices.add(oscillator)
    oscillator.onended = () => {
      voices.delete(oscillator)
      oscillator.disconnect()
      envelope.disconnect()
    }
    oscillator.start(at)
    oscillator.stop(at + length + 0.02)
  }
  const schedule = () => {
    while (nextAt < context.currentTime + 0.2) {
      note(melody[step % melody.length], nextAt, 0.18, 0.2, 'triangle')
      if (step % 4 === 0) note([36, 36, 41, 43][Math.floor(step / 4) % 4], nextAt, 0.38, 0.32, 'sine')
      step++
      nextAt += 60 / 116 / 2
    }
  }
  const stop = () => {
    wanted = false
    generation++
    if (timer !== null) clearInterval(timer)
    timer = null
    master.gain.value = 0
    for (const voice of voices) {
      try {
        voice.stop()
      } catch {
        /* A voice may have just ended. */
      }
    }
    voices.clear()
    if (context.state === 'running') void context.suspend().catch(() => {})
  }
  return {
    async unlock() {
      if (disposed) return
      await context.resume()
    },
    async start(volume: number) {
      if (disposed) return false
      wanted = true
      const ticket = ++generation
      await context.resume()
      if (disposed || ticket !== generation) {
        if (!disposed && !wanted && context.state === 'running') void context.suspend().catch(() => {})
        return false
      }
      master.gain.value = Math.min(0.3, Math.max(0, volume))
      if (timer !== null) return true
      nextAt = context.currentTime + 0.04
      step = 0
      schedule()
      timer = setInterval(schedule, 100)
      return true
    },
    setVolume(volume: number) {
      if (!disposed && timer !== null) master.gain.value = Math.min(0.3, Math.max(0, volume))
    },
    stop,
    dispose() {
      if (disposed) return
      stop()
      disposed = true
      master.disconnect()
      void context.close().catch(() => {})
    },
  }
}
