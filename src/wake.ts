/** Local wake word. Audio stays in this window, including while the window is hidden in the tray. */
export async function armWake(modelUrl: string, sensitivity: number, onWake: (command: string) => void) {
  const mod = await import('vosk-browser')
  const model = await mod.createModel(modelUrl)
  const recognizer = new model.KaldiRecognizer(16000, '["rose","[unk]"]')
  recognizer.setWords(true)
  let armed = false
  const minConf = 0.9 - sensitivity * 0.45
  recognizer.on('result', (message: any) => {
    const text = message.result?.text || ''
    const words = message.result?.result || []
    const rose = words.find((word: { word: string; conf: number }) => word.word === 'rose')
    if (!/\brose\b/i.test(text)) return
    if (rose && rose.conf < minConf) return
    const rest = text.replace(/^.*\brose\b/i, '').trim()
    if (rest) onWake(rest)
    else if (!armed) {
      armed = true
      onWake('')
      setTimeout(() => { armed = false }, 8000)
    }
  })
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }, video: false })
  const audio = new AudioContext()
  const source = audio.createMediaStreamSource(stream)
  const node = audio.createScriptProcessor(4096, 1, 1)
  node.onaudioprocess = (event) => {
    if (document.body.dataset.speaking === '1') return
    try { recognizer.acceptWaveform(event.inputBuffer) } catch { /* model still loading */ }
  }
  source.connect(node)
  node.connect(audio.destination)
  return () => { node.disconnect(); source.disconnect(); stream.getTracks().forEach((track) => track.stop()); model.terminate() }
}
