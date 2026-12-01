import { useEffect, useState } from 'react'

export function toast(texto) {
  window.dispatchEvent(new CustomEvent('frota-toast', { detail: texto }))
}

export function Toaster() {
  const [msg, setMsg] = useState('')
  useEffect(() => {
    let t
    const on = (e) => {
      setMsg(e.detail)
      clearTimeout(t)
      t = setTimeout(() => setMsg(''), 3500)
    }
    window.addEventListener('frota-toast', on)
    return () => {
      window.removeEventListener('frota-toast', on)
      clearTimeout(t)
    }
  }, [])
  return (
    <div className={'toast' + (msg ? ' on' : '')} role="status" aria-live="polite">
      {msg}
    </div>
  )
}
