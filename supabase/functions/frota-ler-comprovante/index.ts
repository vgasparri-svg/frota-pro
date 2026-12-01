// Edge Function: lê a foto de um comprovante e devolve os campos do lançamento.
// Deploy:  supabase functions deploy frota-ler-comprovante
// Segredo: supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
// Só aceita usuários logados (o JWT do Supabase é verificado por padrão).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const CATS = {
  manutencao: ['Preventiva / revisão', 'Óleo e filtros', 'Pneus', 'Freios', 'Suspensão', 'Motor', 'Elétrica', 'Funilaria', 'Outros'],
  despesa: ['Combustível', 'Arla 32', 'Pedágio', 'Alimentação', 'Hospedagem', 'Lavagem', 'Multa', 'Estacionamento', 'Outros'],
}
const CLASSES = [...CATS.manutencao.map((c) => 'manutencao:' + c), ...CATS.despesa.map((c) => 'despesa:' + c)]

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const key = Deno.env.get('ANTHROPIC_API_KEY')
  if (!key) return json({ error: 'ANTHROPIC_API_KEY não configurada' }, 500)

  let image = '', mediaType = 'image/jpeg'
  try {
    const b = await req.json()
    image = String(b.image || '')
    if (['image/jpeg', 'image/png', 'image/webp'].includes(b.mediaType)) mediaType = b.mediaType
  } catch { return json({ error: 'Corpo inválido' }, 400) }
  if (!image || image.length > 7_000_000) return json({ error: 'Imagem ausente ou grande demais' }, 400)

  const prompt = `Você lê fotos de notas fiscais, cupons e recibos brasileiros de gastos com caminhões.
Responda APENAS com um objeto JSON, sem texto antes ou depois, neste formato:
{"valor": número total pago em reais ou null,
 "data": "AAAA-MM-DD" ou null,
 "fornecedor": nome do estabelecimento ou null,
 "descricao": resumo curto do que foi comprado ou feito (até 80 caracteres) ou null,
 "km": hodômetro se aparecer, ou null,
 "classe": uma destas opções exatas ou null: ${JSON.stringify(CLASSES)}}`

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-haiku-5-5',
      max_tokens: 400,
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
        { type: 'text', text: prompt },
      ] }],
    }),
  })
  if (!r.ok) return json({ error: 'Falha na IA', detalhe: await r.text() }, 502)

  const out = await r.json()
  const text: string = (out.content || []).map((c: { text?: string }) => c.text || '').join('')
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) return json({ error: 'Não consegui ler o comprovante' }, 422)
  try {
    const d = JSON.parse(m[0])
    return json({
      valor: Number(d.valor) > 0 ? Number(d.valor) : null,
      data: /^\d{4}-\d{2}-\d{2}$/.test(d.data || '') ? d.data : null,
      fornecedor: d.fornecedor ? String(d.fornecedor).slice(0, 80) : null,
      descricao: d.descricao ? String(d.descricao).slice(0, 160) : null,
      km: Number(d.km) > 0 ? Math.round(Number(d.km)) : null,
      classe: CLASSES.includes(d.classe) ? d.classe : null,
    })
  } catch { return json({ error: 'Resposta da IA ilegível' }, 422) }
})
