import { useMemo, useState } from 'react'
import { ir } from '../lib/rota'
import { useCaminhao } from '../lib/useCaminhao'
import { PERIODOS, alertaRevisao, brl, fdata, inicioPeriodo, kmf, porCategoria, soma } from '../lib/util'
import { Modal, Periodos, Placa } from '../components/ui'
import LancamentoForm from '../components/LancamentoForm'
import VeiculoForm from '../components/VeiculoForm'

export default function Caminhao({ id, ctx }) {
  const { carregando, veiculo, lancamentos, fotos, nomes, recarregar } = useCaminhao(id, ctx.empresa.id)
  const [per, setPer] = useState('mes')
  const [form, setForm] = useState(null) // null | 'novo' | lancamento
  const [editV, setEditV] = useState(false)

  const ls = useMemo(() => lancamentos.filter((l) => l.data >= inicioPeriodo(per)), [lancamentos, per])
  const cats = useMemo(() => porCategoria(ls), [ls])
  const max = cats[0]?.valor || 1

  if (carregando) return <div className="center mut">Carregando…</div>
  if (!veiculo) return <div className="center"><p>Caminhão não encontrado.</p><button className="btn" onClick={() => ir('frota')}>← Voltar à frota</button></div>

  const alerta = alertaRevisao(veiculo, lancamentos.filter((l) => l.tipo === 'manutencao'))
  const podeEditar = (l) => ctx.ehDono || l.criado_por === ctx.user.id

  return (
    <>
      <div className="band">
        <div className="wrap">
          <button className="back" onClick={() => ir('frota')}>← Frota</button>
          <div className="hero">
            <Placa placa={veiculo.placa} grande />
            <div className="info">
              <h2 style={{ fontSize: 30 }}>{veiculo.modelo || 'Sem modelo'}{veiculo.ano ? ` · ${veiculo.ano}` : ''}</h2>
              <p>Motorista: {nomes[veiculo.motorista_id] || '—'}</p>
              <p>Hodômetro: {kmf(veiculo.km)}</p>
              {alerta && <p><span className="pill white">{alerta.texto}</span></p>}
            </div>
          </div>
          <div className="acts">
            <button className="btn pri" onClick={() => setForm('novo')}>+ Lançamento</button>
            <button className="btn on-band" onClick={() => ir('relatorio', veiculo.id)}>Relatório</button>
            {ctx.ehDono && <button className="btn ghost-band" onClick={() => setEditV(true)}>Editar caminhão</button>}
          </div>
        </div>
      </div>

      <div className="sec">
        <div className="wrap">
          <Periodos valor={per} onChange={setPer} opcoes={PERIODOS} />
          <div className="cols">
            <aside>
              <div className="tot">
                <div><b>{brl(soma(ls))}</b><span>Total</span></div>
                <div className="m"><b>{brl(soma(ls, 'manutencao'))}</b><span>Manutenção</span></div>
                <div className="d"><b>{brl(soma(ls, 'despesa'))}</b><span>Despesas</span></div>
              </div>
              <h3>Gastos por categoria</h3>
              <div className="bars">
                {cats.length ? cats.map((c) => (
                  <div key={c.tipo + c.categoria} className={'bar' + (c.tipo === 'manutencao' ? ' m' : '')}>
                    <div className="lab"><span>{c.categoria}</span><b>{brl(c.valor)}</b></div>
                    <div className="tr"><i style={{ width: Math.max(2, (c.valor / max) * 100) + '%' }} /></div>
                  </div>
                )) : <p className="mut">Nada lançado neste período.</p>}
              </div>
            </aside>
            <section>
              <h3 style={{ marginBottom: 10 }}>Lançamentos</h3>
              <ul className="log">
                {ls.length ? ls.map((l) => {
                  const foto = l.foto_path && fotos[l.foto_path]
                  const ok = podeEditar(l)
                  return (
                    <li key={l.id} className={ok ? '' : 'ro'} tabIndex={ok ? 0 : -1} onClick={() => ok && setForm(l)} onKeyDown={(e) => ok && e.key === 'Enter' && setForm(l)}>
                      {foto ? <a href={foto} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}><img className="thumb" src={foto} alt="Comprovante" /></a> : <span className="thumb">sem foto</span>}
                      <div>
                        <div className="strong"><span className={'tag' + (l.tipo === 'manutencao' ? ' m' : '')}>{l.tipo === 'manutencao' ? 'Manut.' : 'Desp.'}</span>{l.categoria}</div>
                        <div className="small mut">{fdata(l.data)}{l.fornecedor ? ` · ${l.fornecedor}` : ''}{l.km ? ` · ${kmf(l.km)}` : ''}{ctx.ehDono && nomes[l.criado_por] ? ` · por ${nomes[l.criado_por]}` : ''}</div>
                        {l.descricao && <div className="small">{l.descricao}</div>}
                        {l.audio_path && fotos[l.audio_path] && (
                          <audio className="mini" controls preload="none" src={fotos[l.audio_path]} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} />
                        )}
                      </div>
                      <div className="money r">{brl(l.valor)}</div>
                    </li>
                  )
                }) : (
                  <li className="ro one"><span className="mut">Nenhum lançamento neste período. Use “+ Lançamento” para registrar.</span></li>
                )}
              </ul>
            </section>
          </div>
        </div>
      </div>

      <Modal aberto={!!form} onFechar={() => setForm(null)} titulo={form && form !== 'novo' ? 'Editar lançamento' : 'Novo lançamento'}>
        <LancamentoForm
          ctx={ctx}
          veiculo={veiculo}
          lancamento={form && form !== 'novo' ? form : null}
          fotoUrl={form && form !== 'novo' && form.foto_path ? fotos[form.foto_path] : ''}
          audioUrl={form && form !== 'novo' && form.audio_path ? fotos[form.audio_path] : ''}
          onSalvo={() => { setForm(null); recarregar() }}
        />
      </Modal>
      <Modal aberto={editV} onFechar={() => setEditV(false)} titulo="Editar caminhão">
        <VeiculoForm ctx={ctx} veiculo={veiculo} onSalvo={() => { setEditV(false); recarregar() }} onExcluido={() => ir('frota')} />
      </Modal>
    </>
  )
}
