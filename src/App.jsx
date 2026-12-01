import { useCallback, useEffect, useState } from 'react'
import { supabase, configurado } from './lib/supabase'
import { Toaster, toast } from './lib/toast'
import { msgErro } from './lib/util'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import Frota from './pages/Frota'
import Caminhao from './pages/Caminhao'
import Relatorio from './pages/Relatorio'
import Equipe from './pages/Equipe'

import { lerHash, ir } from './lib/rota'

export default function App() {
  const [sessao, setSessao] = useState(undefined)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <>
      {!configurado ? (
        <div className="center">
          <h1>FrotaPRO</h1>
          <p>Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.local (veja o README).</p>
        </div>
      ) : sessao === undefined ? (
        <div className="center mut">Carregando…</div>
      ) : !sessao ? (
        <Login />
      ) : (
        <AreaLogada user={sessao.user} />
      )}
      <Toaster />
    </>
  )
}

function AreaLogada({ user }) {
  const [vinculos, setVinculos] = useState(null)
  const [empId, setEmpId] = useState(() => {
    try { return localStorage.getItem('frota_empresa') } catch { return null }
  })
  const [rota, setRota] = useState(lerHash)

  useEffect(() => {
    const on = () => { setRota(lerHash()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from('membros')
      .select('empresa_id, papel, nome, empresas(id, nome, codigo_convite)')
      .eq('user_id', user.id)
    if (error) { toast(msgErro(error)); setVinculos([]); return }
    setVinculos(data || [])
  }, [user.id])

  useEffect(() => { carregar() }, [carregar])

  if (vinculos === null) return <div className="center mut">Carregando…</div>
  if (!vinculos.length) return <Onboarding user={user} onPronto={carregar} />

  const v = vinculos.find((x) => x.empresa_id === empId) || vinculos[0]
  const ctx = { user, empresa: v.empresas, papel: v.papel, ehDono: v.papel === 'dono', recarregar: carregar }

  const trocar = (id) => {
    try { localStorage.setItem('frota_empresa', id) } catch { /* sem storage */ }
    setEmpId(id)
    ir('frota')
  }

  return (
    <div className="app">
      <header className="topbar">
        <button className="logo" onClick={() => ir('frota')}>FrotaPRO</button>
        {vinculos.length > 1 ? (
          <select className="emp" value={v.empresa_id} onChange={(e) => trocar(e.target.value)} aria-label="Empresa">
            {vinculos.map((x) => <option key={x.empresa_id} value={x.empresa_id}>{x.empresas?.nome}</option>)}
          </select>
        ) : (
          <span className="emp">{v.empresas?.nome}</span>
        )}
        <nav>
          {ctx.ehDono && <button className="lnk" onClick={() => ir('equipe')}>Equipe</button>}
          <button className="lnk" onClick={() => supabase.auth.signOut()}>Sair</button>
        </nav>
      </header>
      {rota.tela === 'caminhao' && rota.id ? (
        <Caminhao key={rota.id} id={rota.id} ctx={ctx} />
      ) : rota.tela === 'relatorio' && rota.id ? (
        <Relatorio key={rota.id} id={rota.id} ctx={ctx} />
      ) : rota.tela === 'equipe' && ctx.ehDono ? (
        <Equipe ctx={ctx} />
      ) : (
        <Frota key={ctx.empresa.id} ctx={ctx} />
      )}
    </div>
  )
}
