import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'
import { ir } from '../lib/rota'
import { useAoVivo } from '../lib/aoVivo'
import { alertaRevisao, brl, fdata, fmtPlaca, inicioPeriodo, kmf, msgErro, normPlaca, placaValida, soma } from '../lib/util'
import { Modal, Placa } from '../components/ui'
import VeiculoForm from '../components/VeiculoForm'

export default function Frota({ ctx }) {
  const [veiculos, setVeiculos] = useState(null)
  const [mes, setMes] = useState([])
  const [manut, setManut] = useState([])
  const [q, setQ] = useState('')
  const [novo, setNovo] = useState(null) // null | { placa }

  const carregar = useCallback(async () => {
    const [v, l, m] = await Promise.all([
      supabase.from('veiculos').select('*').eq('empresa_id', ctx.empresa.id).order('placa'),
      supabase.from('lancamentos').select('veiculo_id, tipo, valor').eq('empresa_id', ctx.empresa.id).gte('data', inicioPeriodo('mes')),
      supabase.from('lancamentos').select('veiculo_id, data, prox_km').eq('empresa_id', ctx.empresa.id).eq('tipo', 'manutencao').order('data', { ascending: false }).limit(1000),
    ])
    if (v.error) toast(msgErro(v.error))
    setVeiculos(v.data || [])
    setMes(l.data || [])
    setManut(m.data || [])
  }, [ctx.empresa.id])

  useEffect(() => { carregar() }, [carregar])
  useAoVivo('empresa-' + ctx.empresa.id, [
    { tabela: 'veiculos', filtro: `empresa_id=eq.${ctx.empresa.id}` },
    { tabela: 'lancamentos', filtro: `empresa_id=eq.${ctx.empresa.id}` },
  ], carregar)

  const lista = useMemo(() => (veiculos || []).filter((v) => !q || v.placa.includes(q)), [veiculos, q])
  const alertas = useMemo(() => (veiculos || []).filter((v) => alertaRevisao(v, manut)).length, [veiculos, manut])

  function buscar(e) {
    e.preventDefault()
    const v = (veiculos || []).find((x) => x.placa === q)
    if (v) ir('caminhao', v.id)
    else if (placaValida(q) && ctx.ehDono) setNovo({ placa: q })
    else if (!placaValida(q)) toast('Placa inválida. Use ABC1D23 ou ABC-1234.')
    else toast('Caminhão não encontrado')
  }

  return (
    <>
      <div className="band">
        <div className="wrap">
          <div className="top">
            <div>
              <h1>Frota</h1>
              <p className="sub">Digite a placa para ver manutenções, despesas e relatório.</p>
            </div>
            {ctx.ehDono && <button className="btn on-band" onClick={() => setNovo({ placa: '' })}>+ Caminhão</button>}
          </div>
          <form className="search" role="search" onSubmit={buscar}>
            <span className="flag">BRASIL</span>
            <input id="q" placeholder="ABC1D23" maxLength={8} autoComplete="off" aria-label="Buscar placa" value={fmtPlaca(q)} onChange={(e) => setQ(normPlaca(e.target.value))} />
          </form>
          <div className="figs">
            <div className="fig1"><b>{brl(soma(mes))}</b><span>Gasto no mês</span></div>
            <div className="fig1"><b>{brl(soma(mes, 'manutencao'))}</b><span>Manutenção</span></div>
            <div className="fig1"><b>{brl(soma(mes, 'despesa'))}</b><span>Despesas</span></div>
            <div className="fig1"><b>{veiculos ? veiculos.length : '—'}</b><span>Caminhões</span></div>
            <div className={'fig1' + (alertas ? ' red' : '')}><b>{alertas}</b><span>Revisões a fazer</span></div>
          </div>
        </div>
      </div>

      <div className="sec">
        <div className="wrap">
          {veiculos === null ? (
            <div className="empty">Carregando a frota…</div>
          ) : !lista.length ? (
            <div className="empty">
              {q ? `Nenhum caminhão com “${fmtPlaca(q)}”.` : ctx.ehDono ? 'Nenhum caminhão cadastrado.' : 'Nenhum caminhão atribuído a você ainda. Peça ao dono da frota.'}
              {ctx.ehDono && (!q || placaValida(q)) && (
                <div style={{ marginTop: 12 }}>
                  <button className="btn pri" onClick={() => setNovo({ placa: q })}>{q ? `Cadastrar ${fmtPlaca(q)}` : '+ Cadastrar o primeiro'}</button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid">
              {lista.map((v) => {
                const doMes = mes.filter((l) => l.veiculo_id === v.id)
                const a = alertaRevisao(v, manut)
                const ultima = manut.find((m) => m.veiculo_id === v.id)
                return (
                  <button key={v.id} className="card" onClick={() => ir('caminhao', v.id)}>
                    <Placa placa={v.placa} />
                    <div>
                      <div className="strong">{v.modelo || 'Sem modelo'}{v.ano ? ` · ${v.ano}` : ''}</div>
                      <div className="small mut">{kmf(v.km)}</div>
                    </div>
                    <div className="row"><span className="money">{brl(soma(doMes))}</span><span className="small mut">no mês · {doMes.length} lanç.</span></div>
                    <div className="row small">
                      <span className="mut">Última manutenção: {ultima ? fdata(ultima.data) : '—'}</span>
                      {a && <span className={'pill ' + a.nivel}>{a.texto}</span>}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <Modal aberto={!!novo} onFechar={() => setNovo(null)} titulo="Novo caminhão">
        <VeiculoForm ctx={ctx} placaInicial={novo?.placa} onSalvo={(v) => { setNovo(null); ir('caminhao', v.id) }} />
      </Modal>
    </>
  )
}
