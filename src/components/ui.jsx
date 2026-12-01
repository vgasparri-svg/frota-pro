import { useEffect, useRef, useState } from 'react'
import { fmtPlaca } from '../lib/util'

export function Placa({ placa, grande }) {
  return (
    <span className={'plate' + (grande ? ' big' : '')}>
      <i>BRASIL</i>
      <b>{fmtPlaca(placa)}</b>
    </span>
  )
}

export function Modal({ aberto, onFechar, titulo, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberto && !d.open) d.showModal()
    if (!aberto && d.open) d.close()
  }, [aberto])
  return (
    <dialog ref={ref} onClose={onFechar} onCancel={onFechar}>
      <div className="f">
        <div className="hd">
          <h2>{titulo}</h2>
          <button type="button" className="btn sm" onClick={onFechar}>
            Fechar
          </button>
        </div>
        {aberto && children}
      </div>
    </dialog>
  )
}

// Botão de exclusão em dois toques (evita apagar sem querer, sem usar confirm())
export function BotaoExcluir({ onConfirmar, rotulo = 'Excluir' }) {
  const [armado, setArmado] = useState(false)
  useEffect(() => {
    if (!armado) return
    const t = setTimeout(() => setArmado(false), 3500)
    return () => clearTimeout(t)
  }, [armado])
  return (
    <button
      type="button"
      className={'btn' + (armado ? ' danger' : '')}
      onClick={() => (armado ? (setArmado(false), onConfirmar()) : setArmado(true))}
    >
      {armado ? 'Toque de novo para confirmar' : rotulo}
    </button>
  )
}

export function Periodos({ valor, onChange, opcoes }) {
  return (
    <div className="chips">
      {opcoes.map(([k, t]) => (
        <button key={k} className="chip" aria-pressed={valor === k} onClick={() => onChange(k)}>
          {t}
        </button>
      ))}
    </div>
  )
}
