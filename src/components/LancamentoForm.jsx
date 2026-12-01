import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'
import { CATS, blobParaBase64, hoje, msgErro, num, reduzirImagem } from '../lib/util'
import { BotaoExcluir } from './ui'
import Gravador, { useDitado } from './Gravador'

export default function LancamentoForm({ ctx, veiculo, lancamento, fotoUrl, audioUrl, onSalvo }) {
  const l = lancamento || {}
  const [tipo, setTipo] = useState(l.tipo || 'despesa')
  const [categoria, setCategoria] = useState(l.categoria || CATS[l.tipo || 'despesa'][0])
  const [valor, setValor] = useState(l.valor ? String(l.valor).replace('.', ',') : '')
  const [data, setData] = useState(l.data || hoje())
  const [km, setKm] = useState(l.km || '')
  const [fornecedor, setFornecedor] = useState(l.fornecedor || '')
  const [descricao, setDescricao] = useState(l.descricao || '')
  const [proxKm, setProxKm] = useState(l.prox_km || '')
  const [foto, setFoto] = useState(null) // { blob, url } nova foto
  const [removerFoto, setRemoverFoto] = useState(false)
  const [audio, setAudio] = useState(null) // { blob, url, ext, tipo } novo áudio
  const [removerAudio, setRemoverAudio] = useState(false)
  const ditado = useDitado((t) => setDescricao((d) => (d ? d.replace(/\s*$/, ' ') : '') + t))
  const [lendo, setLendo] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => () => foto?.url && URL.revokeObjectURL(foto.url), [foto])
  useEffect(() => () => audio?.url && URL.revokeObjectURL(audio.url), [audio])

  const mudarTipo = (t) => {
    setTipo(t)
    if (!CATS[t].includes(categoria)) setCategoria(CATS[t][0])
  }

  async function escolherFoto(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const blob = await reduzirImagem(f)
      setFoto({ blob, url: URL.createObjectURL(blob) })
      setRemoverFoto(false)
    } catch {
      toast('Não consegui abrir essa imagem')
    }
  }

  async function lerComIA() {
    if (!foto) return
    setLendo(true)
    try {
      const image = await blobParaBase64(foto.blob)
      const { data: r, error } = await supabase.functions.invoke('ler-comprovante', { body: { image, mediaType: 'image/jpeg' } })
      if (error) throw error
      if (r.valor) setValor(Number(r.valor).toFixed(2).replace('.', ','))
      if (r.data) setData(r.data)
      if (r.fornecedor) setFornecedor(r.fornecedor)
      if (r.descricao) setDescricao(r.descricao)
      if (r.km) setKm(String(r.km))
      if (r.classe) {
        const [t, c] = r.classe.split(':')
        setTipo(t)
        setCategoria(c)
      }
      toast('Campos preenchidos. Confira antes de salvar.')
    } catch {
      toast('Não consegui ler o comprovante. Preencha à mão.')
    }
    setLendo(false)
  }

  async function salvar(e) {
    e.preventDefault()
    const v = num(valor)
    if (!(v > 0)) { toast('Informe o valor'); return }
    setOcupado(true)
    try {
      let foto_path = l.foto_path || null
      const antigo = foto_path
      if (foto) {
        const path = `${ctx.empresa.id}/${crypto.randomUUID()}.jpg`
        const up = await supabase.storage.from('comprovantes').upload(path, foto.blob, { contentType: 'image/jpeg' })
        if (up.error) throw up.error
        foto_path = path
      } else if (removerFoto) {
        foto_path = null
      }
      let audio_path = l.audio_path || null
      const audioAntigo = audio_path
      if (audio) {
        const path = `${ctx.empresa.id}/${crypto.randomUUID()}.${audio.ext}`
        const up = await supabase.storage.from('comprovantes').upload(path, audio.blob, { contentType: audio.tipo })
        if (up.error) throw up.error
        audio_path = path
      } else if (removerAudio) {
        audio_path = null
      }
      const corpo = {
        veiculo_id: veiculo.id,
        tipo,
        categoria,
        valor: Math.round(v * 100) / 100,
        data: data || hoje(),
        km: num(km) > 0 ? Math.round(num(km)) : null,
        fornecedor: fornecedor.trim() || null,
        descricao: descricao.trim() || null,
        prox_km: tipo === 'manutencao' && num(proxKm) > 0 ? Math.round(num(proxKm)) : null,
        foto_path,
        audio_path,
      }
      const { error } = l.id
        ? await supabase.from('lancamentos').update(corpo).eq('id', l.id)
        : await supabase.from('lancamentos').insert(corpo)
      if (error) throw error
      const lixo = [antigo !== foto_path && antigo, audioAntigo !== audio_path && audioAntigo].filter(Boolean)
      if (lixo.length) await supabase.storage.from('comprovantes').remove(lixo)
      toast('Lançamento salvo')
      onSalvo()
    } catch (er) {
      toast(msgErro(er))
    }
    setOcupado(false)
  }

  async function excluir() {
    const { error } = await supabase.from('lancamentos').delete().eq('id', l.id)
    if (error) { toast(msgErro(error)); return }
    const arquivos = [l.foto_path, l.audio_path].filter(Boolean)
    if (arquivos.length) await supabase.storage.from('comprovantes').remove(arquivos)
    toast('Lançamento excluído')
    onSalvo()
  }

  const preview = foto?.url || (!removerFoto && fotoUrl) || ''
  const ouvir = audio?.url || (!removerAudio && audioUrl) || ''

  return (
    <form className="fgrid" onSubmit={salvar}>
      <div className="seg" role="radiogroup" aria-label="Tipo">
        <label><input type="radio" name="tp" checked={tipo === 'manutencao'} onChange={() => mudarTipo('manutencao')} /><span>Manutenção</span></label>
        <label><input type="radio" name="tp" checked={tipo === 'despesa'} onChange={() => mudarTipo('despesa')} /><span>Despesa</span></label>
      </div>

      <div className="foto">
        {preview && <img src={preview} alt="Foto do comprovante" />}
        <div className="fbar">
          <label className="btn">
            {preview ? 'Trocar foto' : 'Tirar / escolher foto'}
            <input type="file" accept="image/*" capture="environment" hidden onChange={escolherFoto} />
          </label>
          {foto && <button type="button" className="btn" disabled={lendo} onClick={lerComIA}>{lendo ? 'Lendo…' : 'Ler comprovante com IA'}</button>}
          {preview && <button type="button" className="btn sm" onClick={() => { setFoto(null); setRemoverFoto(true) }}>Remover foto</button>}
        </div>
        {!preview && <span className="small mut">Foto da nota, cupom ou recibo do que foi gasto.</span>}
      </div>

      <div className="two">
        <label>Categoria
          <select id="lCat" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            {CATS[tipo].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Valor (R$)<input id="lVal" inputMode="decimal" required value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" /></label>
      </div>
      <div className="two">
        <label>Data<input id="lData" type="date" required value={data} onChange={(e) => setData(e.target.value)} /></label>
        <label>Km no momento<input id="lKm" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} placeholder={veiculo.km ? String(veiculo.km) : 'Hodômetro'} /></label>
      </div>
      <label>Oficina / fornecedor / local<input id="lForn" value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} placeholder="Ex.: Posto Graal BR-116" /></label>
      <div className="audio">
        <div className="strong small">Descrição por áudio</div>
        {ouvir ? (
          <div className="fbar">
            <audio controls src={ouvir} preload="metadata" />
            <button type="button" className="btn sm" onClick={() => { setAudio(null); setRemoverAudio(true) }}>Apagar áudio</button>
          </div>
        ) : (
          <>
            <Gravador onPronto={(a) => { setAudio(a); setRemoverAudio(false) }} />
            <span className="small mut">Toque, fale o que foi feito ou comprado e toque de novo para parar.</span>
          </>
        )}
      </div>
      <label>Descrição (texto, opcional)
        <textarea id="lDesc" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="O que foi feito ou comprado" />
      </label>
      {ditado.disponivel && (
        <button type="button" className={'btn sm' + (ditado.ouvindo ? ' danger' : '')} style={{ justifySelf: 'start' }} onClick={ditado.alternar}>
          {ditado.ouvindo ? 'Parar de ouvir' : 'Falar a descrição (vira texto)'}
        </button>
      )}
      {tipo === 'manutencao' && (
        <label>Próxima revisão em (km)<input id="lProx" inputMode="numeric" value={proxKm} onChange={(e) => setProxKm(e.target.value)} placeholder="Ex.: 260000" /></label>
      )}
      <div className="fbar">
        {l.id ? <BotaoExcluir onConfirmar={excluir} /> : <span />}
        <button className="btn pri" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar lançamento'}</button>
      </div>
    </form>
  )
}
