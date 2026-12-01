import { useEffect, useRef, useState } from 'react'
import { toast } from '../lib/toast'

const MAX_SEG = 120

// Escolhe um formato que o navegador grava (Android/Chrome: webm; iPhone/Safari: mp4)
function formato() {
  const opcoes = [
    ['audio/webm;codecs=opus', 'webm'],
    ['audio/webm', 'webm'],
    ['audio/mp4', 'm4a'],
    ['audio/ogg;codecs=opus', 'ogg'],
  ]
  if (typeof MediaRecorder === 'undefined') return null
  for (const [tipo, ext] of opcoes) if (MediaRecorder.isTypeSupported?.(tipo)) return { tipo, ext }
  return { tipo: '', ext: 'webm' }
}

export const gravacaoDisponivel = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

// Grava um áudio curto. Entrega { blob, url, ext, tipo } via onPronto.
export default function Gravador({ onPronto }) {
  const [gravando, setGravando] = useState(false)
  const [seg, setSeg] = useState(0)
  const rec = useRef(null)
  const stream = useRef(null)
  const timer = useRef(null)

  useEffect(() => () => parar(true), [])

  async function iniciar() {
    const fmt = formato()
    if (!fmt || !gravacaoDisponivel()) { toast('Este celular não permite gravar áudio aqui.'); return }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      toast('Permita o uso do microfone para gravar.')
      return
    }
    const partes = []
    const r = new MediaRecorder(stream.current, fmt.tipo ? { mimeType: fmt.tipo } : undefined)
    r.ondataavailable = (e) => e.data.size && partes.push(e.data)
    r.onstop = () => {
      stream.current?.getTracks().forEach((t) => t.stop())
      if (r._descartar || !partes.length) return
      const tipo = (r.mimeType || fmt.tipo || 'audio/webm').split(';')[0]
      const blob = new Blob(partes, { type: tipo })
      onPronto({ blob, url: URL.createObjectURL(blob), ext: tipo.includes('mp4') ? 'm4a' : fmt.ext, tipo })
    }
    rec.current = r
    r.start()
    setSeg(0)
    setGravando(true)
    timer.current = setInterval(() => {
      setSeg((s) => {
        if (s + 1 >= MAX_SEG) parar()
        return s + 1
      })
    }, 1000)
  }

  function parar(descartar = false) {
    clearInterval(timer.current)
    const r = rec.current
    if (r && r.state !== 'inactive') {
      r._descartar = descartar
      r.stop()
    } else {
      stream.current?.getTracks().forEach((t) => t.stop())
    }
    rec.current = null
    setGravando(false)
  }

  return gravando ? (
    <button type="button" className="btn rec on" onClick={() => parar()}>
      <span className="dot" aria-hidden="true" /> Parar gravação · {mmss(seg)}
    </button>
  ) : (
    <button type="button" className="btn rec" onClick={iniciar}>
      <span className="mic" aria-hidden="true" /> Gravar áudio
    </button>
  )
}

// Ditado: transforma fala em texto (Chrome/Android e Safari recentes)
export function useDitado(onTexto) {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
  const [ouvindo, setOuvindo] = useState(false)
  const ref = useRef(null)

  useEffect(() => () => ref.current?.abort?.(), [])

  function alternar() {
    if (!SR) return
    if (ouvindo) { ref.current?.stop(); return }
    const r = new SR()
    r.lang = 'pt-BR'
    r.interimResults = false
    r.continuous = true
    r.onresult = (e) => {
      let t = ''
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript
      if (t.trim()) onTexto(t.trim())
    }
    r.onerror = (e) => { if (e.error === 'not-allowed') toast('Permita o uso do microfone.'); setOuvindo(false) }
    r.onend = () => setOuvindo(false)
    ref.current = r
    r.start()
    setOuvindo(true)
  }

  return { disponivel: !!SR, ouvindo, alternar }
}
