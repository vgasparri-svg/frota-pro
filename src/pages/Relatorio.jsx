import { useMemo, useState } from 'react'
import { ir } from '../lib/rota'
import { toast } from '../lib/toast'
import { useCaminhao } from '../lib/useCaminhao'
import { PERIODOS, blobParaDataUrl, brl, fdata, fmtPlaca, hoje, inicioPeriodo, kmf, porCategoria, rotuloPeriodo, soma } from '../lib/util'
import { Periodos, Placa } from '../components/ui'

async function carregarImagem(url) {
  const blob = await (await fetch(url)).blob()
  const dataUrl = await blobParaDataUrl(blob)
  const dim = await new Promise((res) => {
    const i = new Image()
    i.onload = () => res({ w: i.width, h: i.height })
    i.onerror = () => res({ w: 1, h: 1 })
    i.src = dataUrl
  })
  return { dataUrl, ...dim }
}

export default function Relatorio({ id, ctx }) {
  const { carregando, veiculo, lancamentos, fotos, nomes } = useCaminhao(id, ctx.empresa.id)
  const [per, setPer] = useState('mes')
  const [gerando, setGerando] = useState(false)

  const ls = useMemo(() => lancamentos.filter((l) => l.data >= inicioPeriodo(per)), [lancamentos, per])
  const cats = useMemo(() => porCategoria(ls), [ls])
  const total = soma(ls)

  if (carregando) return <div className="center mut">Carregando…</div>
  if (!veiculo) return <div className="center"><button className="btn" onClick={() => ir('frota')}>← Voltar</button></div>

  const comFoto = ls.filter((l) => l.foto_path && fotos[l.foto_path])
  const cab = `${veiculo.modelo || ''}${veiculo.ano ? ' · ' + veiculo.ano : ''} · Motorista ${nomes[veiculo.motorista_id] || '—'} · ${kmf(veiculo.km)}`

  function texto() {
    return [
      `Relatório – ${fmtPlaca(veiculo.placa)}${veiculo.modelo ? ' (' + veiculo.modelo + ')' : ''}`,
      `Período: ${rotuloPeriodo(per)}`,
      `Total: ${brl(total)} | Manutenção: ${brl(soma(ls, 'manutencao'))} | Despesas: ${brl(soma(ls, 'despesa'))}`,
      '',
      'Por categoria:',
      ...cats.map((c) => `- ${c.categoria}: ${brl(c.valor)}`),
      '',
      'Lançamentos:',
      ...ls.map((l) => `${fdata(l.data)} · ${l.categoria}${l.fornecedor ? ' · ' + l.fornecedor : ''} · ${brl(l.valor)}`),
    ].join('\n')
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto())
      toast('Resumo copiado. Cole no WhatsApp ou e-mail.')
    } catch {
      toast('Não consegui copiar neste navegador')
    }
  }

  async function baixarPdf() {
    setGerando(true)
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
      const doc = new jsPDF({ unit: 'mm', format: 'a4' })
      const W = doc.internal.pageSize.getWidth()
      const azul = [11, 61, 145]
      doc.setFillColor(...azul).rect(0, 0, W, 26, 'F')
      doc.setTextColor(255).setFont('helvetica', 'bold').setFontSize(16).text('Relatório de manutenção e despesas', 14, 12)
      doc.setFont('helvetica', 'normal').setFontSize(10).text(`${ctx.empresa.nome} · emitido em ${fdata(hoje())}`, 14, 19)
      doc.setFillColor(255).setDrawColor(0).roundedRect(W - 58, 5, 44, 16, 2, 2, 'FD')
      doc.setTextColor(0).setFont('helvetica', 'bold').setFontSize(18).text(fmtPlaca(veiculo.placa), W - 36, 16, { align: 'center' })

      doc.setTextColor(30).setFont('helvetica', 'normal').setFontSize(10)
      doc.text(cab, 14, 34)
      doc.text(`Período: ${rotuloPeriodo(per)}`, 14, 40)
      doc.setFont('helvetica', 'bold').setFontSize(12)
      doc.text(`Total ${brl(total)}`, 14, 49)
      doc.setTextColor(200, 32, 42).text(`Manutenção ${brl(soma(ls, 'manutencao'))}`, 80, 49)
      doc.setTextColor(...azul).text(`Despesas ${brl(soma(ls, 'despesa'))}`, 146, 49)
      doc.setTextColor(30)

      autoTable(doc, {
        startY: 55,
        head: [['Categoria', 'Tipo', 'Valor', '%']],
        body: cats.map((c) => [c.categoria, c.tipo === 'manutencao' ? 'Manutenção' : 'Despesa', brl(c.valor), total ? Math.round((c.valor / total) * 100) + '%' : '0%']),
        headStyles: { fillColor: azul },
        columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' } },
        styles: { fontSize: 9 },
      })
      autoTable(doc, {
        startY: doc.lastAutoTable.finalY + 8,
        head: [['Data', 'Tipo', 'Categoria', 'Local / descrição', 'Km', 'Valor']],
        body: ls.map((l) => [fdata(l.data), l.tipo === 'manutencao' ? 'Manut.' : 'Desp.', l.categoria, [l.fornecedor, l.descricao, l.audio_path && '(tem áudio no app)'].filter(Boolean).join(' — '), l.km ? l.km.toLocaleString('pt-BR') : '', brl(l.valor)]),
        foot: [['', '', '', 'Total', '', brl(total)]],
        headStyles: { fillColor: azul },
        footStyles: { fillColor: [240, 242, 246], textColor: 20 },
        columnStyles: { 4: { halign: 'right' }, 5: { halign: 'right', cellWidth: 26 } },
        styles: { fontSize: 8.5 },
      })

      // Comprovantes: 2 por página
      if (comFoto.length) {
        let y = 0
        for (let i = 0; i < comFoto.length; i++) {
          if (i % 2 === 0) {
            doc.addPage()
            doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(30).text(`Comprovantes – ${fmtPlaca(veiculo.placa)}`, 14, 14)
            y = 22
          }
          const l = comFoto[i]
          try {
            const img = await carregarImagem(fotos[l.foto_path])
            const maxW = W - 28, maxH = 118
            const k = Math.min(maxW / img.w, maxH / img.h)
            doc.addImage(img.dataUrl, 'JPEG', 14, y, img.w * k, img.h * k)
          } catch { /* imagem indisponível */ }
          doc.setFont('helvetica', 'normal').setFontSize(9).text(`${fdata(l.data)} · ${l.categoria} · ${l.fornecedor || ''} · ${brl(l.valor)}`, 14, y + 123)
          y += 132
        }
      }
      doc.save(`relatorio-${veiculo.placa}-${hoje()}.pdf`)
    } catch (e) {
      console.error(e)
      toast('Não consegui gerar o PDF')
    }
    setGerando(false)
  }

  return (
    <div className="sec">
      <div className="doc">
        <div className="acts" style={{ margin: '0 0 20px' }}>
          <button className="btn" onClick={() => ir('caminhao', veiculo.id)}>← Voltar</button>
          <button className="btn pri" disabled={gerando} onClick={baixarPdf}>{gerando ? 'Gerando PDF…' : 'Baixar PDF'}</button>
          <button className="btn" onClick={copiar}>Copiar resumo</button>
        </div>
        <header>
          <div>
            <h1>Relatório de manutenção e despesas</h1>
            <p className="mut" style={{ margin: '6px 0 0' }}>{cab}<br />Período: {rotuloPeriodo(per)} · Emitido em {fdata(hoje())}</p>
          </div>
          <Placa placa={veiculo.placa} />
        </header>
        <div style={{ margin: '16px 0' }}><Periodos valor={per} onChange={setPer} opcoes={PERIODOS} /></div>
        <div className="tot">
          <div><b>{brl(total)}</b><span>Total</span></div>
          <div className="m"><b>{brl(soma(ls, 'manutencao'))}</b><span>Manutenção</span></div>
          <div className="d"><b>{brl(soma(ls, 'despesa'))}</b><span>Despesas</span></div>
        </div>

        <h3>Por categoria</h3>
        <div className="scroll" style={{ margin: '8px 0 24px' }}>
          <table>
            <thead><tr><th>Categoria</th><th>Tipo</th><th className="n">Valor</th><th className="n">%</th></tr></thead>
            <tbody>
              {cats.length ? cats.map((c) => (
                <tr key={c.tipo + c.categoria}><td>{c.categoria}</td><td>{c.tipo === 'manutencao' ? 'Manutenção' : 'Despesa'}</td><td className="n">{brl(c.valor)}</td><td className="n">{total ? Math.round((c.valor / total) * 100) : 0}%</td></tr>
              )) : <tr><td colSpan={4} className="mut">Sem lançamentos no período.</td></tr>}
            </tbody>
          </table>
        </div>

        <h3>Lançamentos</h3>
        <div className="scroll" style={{ margin: '8px 0 24px' }}>
          <table>
            <thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Local / descrição</th><th className="n">Km</th><th className="n">Valor</th></tr></thead>
            <tbody>
              {ls.map((l) => (
                <tr key={l.id}><td className="nw">{fdata(l.data)}</td><td>{l.tipo === 'manutencao' ? 'Manut.' : 'Desp.'}</td><td>{l.categoria}</td><td>{[l.fornecedor, l.descricao].filter(Boolean).join(' — ')}{l.audio_path && fotos[l.audio_path] && <audio className="mini" controls preload="none" src={fotos[l.audio_path]} />}</td><td className="n">{l.km ? l.km.toLocaleString('pt-BR') : ''}</td><td className="n">{brl(l.valor)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={5}>Total</td><td className="n">{brl(total)}</td></tr></tfoot>
          </table>
        </div>

        {comFoto.length > 0 && (
          <>
            <h3>Comprovantes ({comFoto.length})</h3>
            <div className="photos">
              {comFoto.map((l) => (
                <figure key={l.id}>
                  <a href={fotos[l.foto_path]} target="_blank" rel="noreferrer"><img src={fotos[l.foto_path]} alt={`Comprovante ${l.categoria}`} /></a>
                  <figcaption>{fdata(l.data)} · {l.categoria} · <b>{brl(l.valor)}</b></figcaption>
                </figure>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
