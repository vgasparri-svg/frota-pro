export const CATS = {
  manutencao: ['Preventiva / revisão', 'Óleo e filtros', 'Pneus', 'Freios', 'Suspensão', 'Motor', 'Elétrica', 'Funilaria', 'Outros'],
  despesa: ['Combustível', 'Arla 32', 'Pedágio', 'Alimentação', 'Hospedagem', 'Lavagem', 'Multa', 'Estacionamento', 'Outros'],
}

export const PERIODOS = [
  ['mes', 'Este mês'],
  ['3m', '3 meses'],
  ['ano', 'Este ano'],
  ['tudo', 'Tudo'],
]

export const normPlaca = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7)
export const placaValida = (p) => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p)
export const fmtPlaca = (p) => (/^[A-Z]{3}[0-9]{4}$/.test(p) ? p.slice(0, 3) + '-' + p.slice(3) : p)

export const brl = (n) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const kmf = (n) => (Number(n) > 0 ? Number(n).toLocaleString('pt-BR') + ' km' : '—')
export const num = (v) => {
  const s = String(v ?? '').trim()
  if (!s) return 0
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
  return Number.isFinite(n) ? n : 0
}

export const isoDate = (d) => {
  const x = new Date(d)
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset())
  return x.toISOString().slice(0, 10)
}
export const hoje = () => isoDate(new Date())
export const fdata = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—')

export function inicioPeriodo(per) {
  const d = new Date()
  if (per === 'mes') return isoDate(new Date(d.getFullYear(), d.getMonth(), 1))
  if (per === '3m') return isoDate(new Date(d.getFullYear(), d.getMonth() - 2, 1))
  if (per === 'ano') return isoDate(new Date(d.getFullYear(), 0, 1))
  return ''
}
export const rotuloPeriodo = (per) => {
  const i = inicioPeriodo(per)
  return i ? `${fdata(i)} a ${fdata(hoje())}` : 'todo o histórico'
}

export const soma = (ls, tipo) => ls.filter((l) => !tipo || l.tipo === tipo).reduce((s, l) => s + (Number(l.valor) || 0), 0)

export function porCategoria(ls) {
  const g = {}
  for (const l of ls) {
    const k = l.tipo + '|' + (l.categoria || 'Outros')
    g[k] = (g[k] || 0) + (Number(l.valor) || 0)
  }
  return Object.entries(g)
    .map(([k, valor]) => ({ tipo: k.split('|')[0], categoria: k.split('|')[1], valor }))
    .sort((a, b) => b.valor - a.valor)
}

// Alerta de revisão: usa a manutenção mais recente que tenha "próxima revisão em km"
export function alertaRevisao(veiculo, manutencoes) {
  const ms = manutencoes
    .filter((m) => m.veiculo_id === veiculo.id && Number(m.prox_km) > 0)
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''))
  if (!ms.length) return null
  const px = Number(ms[0].prox_km)
  const km = Number(veiculo.km) || 0
  if (km >= px) return { nivel: 'venc', texto: 'Revisão vencida' }
  if (px - km <= 2000) return { nivel: 'prox', texto: `Revisão em ${(px - km).toLocaleString('pt-BR')} km` }
  return null
}

// Reduz a foto antes de subir (economiza dados do motorista e espaço no Storage)
export function reduzirImagem(file, max = 1600, qualidade = 0.75) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const u = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(u)
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao converter imagem'))), 'image/jpeg', qualidade)
    }
    img.onerror = () => {
      URL.revokeObjectURL(u)
      reject(new Error('Imagem inválida'))
    }
    img.src = u
  })
}

export const blobParaBase64 = (blob) =>
  new Promise((resolve) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.readAsDataURL(blob)
  })

export const blobParaDataUrl = (blob) =>
  new Promise((resolve) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.readAsDataURL(blob)
  })

export function msgErro(e) {
  const m = e?.message || String(e || '')
  if (/duplicate key|unique/i.test(m)) return 'Essa placa já está cadastrada.'
  if (/row-level security|permission/i.test(m)) return 'Você não tem permissão para isso.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão. Tente de novo.'
  return m || 'Algo deu errado.'
}
