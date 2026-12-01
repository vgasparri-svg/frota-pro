import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'
import { msgErro } from '../lib/util'

export default function Onboarding({ user, onPronto }) {
  const [modo, setModo] = useState('dono')
  const [empresa, setEmpresa] = useState('')
  const [codigo, setCodigo] = useState('')
  const [nome, setNome] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    setOcupado(true)
    const { error } =
      modo === 'dono'
        ? await supabase.rpc('criar_empresa', { p_nome: empresa, p_seu_nome: nome })
        : await supabase.rpc('entrar_empresa', { p_codigo: codigo, p_seu_nome: nome })
    setOcupado(false)
    if (error) { toast(msgErro(error)); return }
    toast(modo === 'dono' ? 'Empresa criada!' : 'Você entrou na empresa.')
    onPronto()
  }

  return (
    <div className="login">
      <div className="band">
        <div className="wrap narrow">
          <h1>Bem-vindo ao FrotaPRO</h1>
          <p className="sub">Logado como {user.email}</p>
        </div>
      </div>
      <form className="f card-form" onSubmit={enviar}>
        <div className="seg" role="radiogroup" aria-label="Como você vai usar">
          <label><input type="radio" name="modo" checked={modo === 'dono'} onChange={() => setModo('dono')} /><span>Sou dono da frota</span></label>
          <label><input type="radio" name="modo" checked={modo === 'motorista'} onChange={() => setModo('motorista')} /><span>Sou motorista</span></label>
        </div>
        <label>Seu nome<input id="nome" required value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Como aparece para a equipe" /></label>
        {modo === 'dono' ? (
          <label>Nome da empresa<input id="empresa" required value={empresa} onChange={(e) => setEmpresa(e.target.value)} placeholder="Ex.: Transportes Silva" /></label>
        ) : (
          <label>Código de convite<input id="codigo" required value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="Peça ao dono da frota" style={{ textTransform: 'uppercase', letterSpacing: '.1em', fontWeight: 700 }} /></label>
        )}
        <button className="btn pri" disabled={ocupado}>{ocupado ? 'Aguarde…' : modo === 'dono' ? 'Criar empresa' : 'Entrar na empresa'}</button>
        <button type="button" className="lnk dark small" onClick={() => supabase.auth.signOut()}>Sair</button>
      </form>
    </div>
  )
}
