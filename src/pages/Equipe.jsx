import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'
import { ir } from '../lib/rota'
import { msgErro } from '../lib/util'
import { BotaoExcluir, Placa } from '../components/ui'

export default function Equipe({ ctx }) {
  const [membros, setMembros] = useState([])
  const [veiculos, setVeiculos] = useState([])
  const [codigo, setCodigo] = useState(ctx.empresa.codigo_convite)
  const [nomeEmp, setNomeEmp] = useState(ctx.empresa.nome)

  const carregar = useCallback(async () => {
    const [m, v, e] = await Promise.all([
      supabase.from('membros').select('*').eq('empresa_id', ctx.empresa.id).order('papel').order('nome'),
      supabase.from('veiculos').select('id, placa, modelo, motorista_id').eq('empresa_id', ctx.empresa.id).order('placa'),
      supabase.from('empresas').select('codigo_convite, nome').eq('id', ctx.empresa.id).single(),
    ])
    setMembros(m.data || [])
    setVeiculos(v.data || [])
    if (e.data) { setCodigo(e.data.codigo_convite); setNomeEmp(e.data.nome) }
  }, [ctx.empresa.id])

  useEffect(() => { carregar() }, [carregar])

  const convite = `Acesse o FrotaPRO em ${window.location.origin}, crie sua conta, escolha "Sou motorista" e use o código ${codigo}.`

  async function copiar() {
    try { await navigator.clipboard.writeText(convite); toast('Convite copiado. Mande para o motorista.') } catch { toast('Não consegui copiar') }
  }
  async function novoCodigo() {
    const { data, error } = await supabase.rpc('novo_codigo_convite', { p_empresa: ctx.empresa.id })
    if (error) { toast(msgErro(error)); return }
    setCodigo(data)
    toast('Código novo gerado. O antigo deixou de valer.')
  }
  async function salvarNome(e) {
    e.preventDefault()
    const { error } = await supabase.from('empresas').update({ nome: nomeEmp.trim() }).eq('id', ctx.empresa.id)
    if (error) { toast(msgErro(error)); return }
    toast('Nome salvo')
    ctx.recarregar()
  }
  async function mudarPapel(m, papel) {
    const { error } = await supabase.from('membros').update({ papel }).eq('empresa_id', ctx.empresa.id).eq('user_id', m.user_id)
    if (error) { toast(msgErro(error)); return }
    carregar()
  }
  async function remover(m) {
    const { error } = await supabase.from('membros').delete().eq('empresa_id', ctx.empresa.id).eq('user_id', m.user_id)
    if (error) { toast(msgErro(error)); return }
    await supabase.from('veiculos').update({ motorista_id: null }).eq('empresa_id', ctx.empresa.id).eq('motorista_id', m.user_id)
    toast('Removido da equipe')
    carregar()
  }
  async function atribuir(v, uid) {
    const { error } = await supabase.from('veiculos').update({ motorista_id: uid || null }).eq('id', v.id)
    if (error) { toast(msgErro(error)); return }
    setVeiculos((vs) => vs.map((x) => (x.id === v.id ? { ...x, motorista_id: uid || null } : x)))
  }

  return (
    <>
      <div className="band">
        <div className="wrap">
          <button className="back" onClick={() => ir('frota')}>← Frota</button>
          <h1>Equipe</h1>
          <p className="sub">Convide motoristas e defina quem dirige cada caminhão.</p>
        </div>
      </div>
      <div className="sec">
        <div className="wrap cols">
          <aside className="panel">
            <h3>Convidar motorista</h3>
            <p className="small mut">O motorista cria a conta, escolhe “Sou motorista” e digita este código.</p>
            <div className="codigo">{codigo}</div>
            <div className="acts" style={{ marginTop: 12 }}>
              <button className="btn pri" onClick={copiar}>Copiar convite</button>
              <button className="btn" onClick={novoCodigo}>Gerar novo código</button>
            </div>
            <form className="fgrid" style={{ marginTop: 24 }} onSubmit={salvarNome}>
              <label>Nome da empresa<input id="nomeEmp" value={nomeEmp} onChange={(e) => setNomeEmp(e.target.value)} required /></label>
              <button className="btn">Salvar nome</button>
            </form>
          </aside>
          <section>
            <h3>Pessoas</h3>
            <ul className="log" style={{ marginTop: 10 }}>
              {membros.map((m) => (
                <li key={m.user_id} className="ro two-col">
                  <div>
                    <div className="strong">{m.nome || m.email}{m.user_id === ctx.user.id ? ' (você)' : ''}</div>
                    <div className="small mut">{m.email}</div>
                  </div>
                  <div className="acts" style={{ margin: 0 }}>
                    <select value={m.papel} disabled={m.user_id === ctx.user.id} onChange={(e) => mudarPapel(m, e.target.value)} aria-label="Papel">
                      <option value="motorista">Motorista</option>
                      <option value="dono">Dono</option>
                    </select>
                    {m.user_id !== ctx.user.id && <BotaoExcluir rotulo="Remover" onConfirmar={() => remover(m)} />}
                  </div>
                </li>
              ))}
            </ul>

            <h3 style={{ marginTop: 28 }}>Quem dirige cada caminhão</h3>
            <ul className="log" style={{ marginTop: 10 }}>
              {veiculos.length ? veiculos.map((v) => (
                <li key={v.id} className="ro two-col">
                  <div className="row-c"><Placa placa={v.placa} /><span className="small mut">{v.modelo}</span></div>
                  <select value={v.motorista_id || ''} onChange={(e) => atribuir(v, e.target.value)} aria-label={`Motorista do ${v.placa}`}>
                    <option value="">Sem motorista</option>
                    {membros.map((m) => <option key={m.user_id} value={m.user_id}>{m.nome || m.email}</option>)}
                  </select>
                </li>
              )) : <li className="ro one"><span className="mut">Cadastre caminhões na tela da frota.</span></li>}
            </ul>
          </section>
        </div>
      </div>
    </>
  )
}
