import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'
import { fmtPlaca, msgErro, normPlaca, num, placaValida } from '../lib/util'
import { BotaoExcluir } from './ui'

// Cadastro/edição de caminhão (só o dono abre este formulário)
export default function VeiculoForm({ ctx, veiculo, placaInicial, onSalvo, onExcluido }) {
  const [placa, setPlaca] = useState(veiculo ? fmtPlaca(veiculo.placa) : placaInicial ? fmtPlaca(placaInicial) : '')
  const [modelo, setModelo] = useState(veiculo?.modelo || '')
  const [ano, setAno] = useState(veiculo?.ano || '')
  const [km, setKm] = useState(veiculo?.km || '')
  const [motorista, setMotorista] = useState(veiculo?.motorista_id || '')
  const [equipe, setEquipe] = useState([])
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    supabase.from('membros').select('user_id, nome, email, papel').eq('empresa_id', ctx.empresa.id).order('nome')
      .then(({ data }) => setEquipe(data || []))
  }, [ctx.empresa.id])

  async function salvar(e) {
    e.preventDefault()
    const p = veiculo ? veiculo.placa : normPlaca(placa)
    if (!placaValida(p)) { toast('Placa inválida. Use ABC1D23 ou ABC-1234.'); return }
    const anoN = parseInt(String(ano).replace(/\D/g, ''), 10)
    const corpo = { placa: p, modelo: modelo.trim() || null, ano: anoN || null, km: Math.round(num(km)), motorista_id: motorista || null }
    setOcupado(true)
    const q = veiculo
      ? supabase.from('veiculos').update(corpo).eq('id', veiculo.id).select().single()
      : supabase.from('veiculos').insert({ ...corpo, empresa_id: ctx.empresa.id }).select().single()
    const { data, error } = await q
    setOcupado(false)
    if (error) { toast(msgErro(error)); return }
    toast('Caminhão salvo')
    onSalvo(data)
  }

  async function excluir() {
    const { data: fotos } = await supabase.from('lancamentos').select('foto_path, audio_path').eq('veiculo_id', veiculo.id)
    const { error } = await supabase.from('veiculos').delete().eq('id', veiculo.id)
    if (error) { toast(msgErro(error)); return }
    const paths = (fotos || []).flatMap((f) => [f.foto_path, f.audio_path]).filter(Boolean)
    if (paths.length) await supabase.storage.from('comprovantes').remove(paths)
    toast('Caminhão excluído')
    onExcluido()
  }

  return (
    <form className="fgrid" onSubmit={salvar}>
      <label>Placa
        <input id="vPlaca" required maxLength={8} disabled={!!veiculo} value={placa} onChange={(e) => setPlaca(e.target.value.toUpperCase())} placeholder="ABC1D23" autoComplete="off" className="inp-placa" />
      </label>
      <div className="two">
        <label>Modelo<input id="vModelo" value={modelo} onChange={(e) => setModelo(e.target.value)} placeholder="Ex.: Volvo FH 540" /></label>
        <label>Ano<input id="vAno" inputMode="numeric" maxLength={4} value={ano} onChange={(e) => setAno(e.target.value)} placeholder="2021" /></label>
      </div>
      <div className="two">
        <label>Km atual<input id="vKm" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} placeholder="0" /></label>
        <label>Motorista
          <select id="vMot" value={motorista} onChange={(e) => setMotorista(e.target.value)}>
            <option value="">Sem motorista</option>
            {equipe.map((m) => <option key={m.user_id} value={m.user_id}>{m.nome || m.email}{m.papel === 'dono' ? ' (dono)' : ''}</option>)}
          </select>
        </label>
      </div>
      <p className="small mut" style={{ margin: 0 }}>O motorista só enxerga os caminhões atribuídos a ele. Convide motoristas em Equipe.</p>
      <div className="fbar">
        {veiculo ? <BotaoExcluir rotulo="Excluir caminhão" onConfirmar={excluir} /> : <span />}
        <button className="btn pri" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  )
}
