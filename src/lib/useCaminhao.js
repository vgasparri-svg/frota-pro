import { useCallback, useEffect, useState } from 'react'
import { supabase, BUCKET } from './supabase'
import { msgErro } from './util'
import { toast } from './toast'
import { useAoVivo } from './aoVivo'

// Carrega um caminhão, todos os lançamentos dele e links temporários das fotos
export function useCaminhao(id, empresaId) {
  const [estado, setEstado] = useState({ carregando: true, veiculo: null, lancamentos: [], fotos: {}, nomes: {} })

  const carregar = useCallback(async () => {
    const [v, l, m] = await Promise.all([
      supabase.from('veiculos').select('*').eq('id', id).maybeSingle(),
      supabase.from('lancamentos').select('*').eq('veiculo_id', id).order('data', { ascending: false }).order('criado_em', { ascending: false }),
      supabase.from('membros').select('user_id, nome, email').eq('empresa_id', empresaId),
    ])
    if (v.error || l.error) toast(msgErro(v.error || l.error))
    const lancamentos = l.data || []
    const paths = lancamentos.flatMap((x) => [x.foto_path, x.audio_path]).filter(Boolean)
    const fotos = {}
    if (paths.length) {
      const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 60 * 60)
      for (const s of data || []) if (s.signedUrl) fotos[s.path] = s.signedUrl
    }
    const nomes = {}
    for (const x of m.data || []) nomes[x.user_id] = x.nome || x.email
    setEstado({ carregando: false, veiculo: v.data, lancamentos, fotos, nomes })
  }, [id, empresaId])

  useEffect(() => { carregar() }, [carregar])
  useAoVivo('veiculo-' + id, [
    { tabela: 'veiculos', filtro: `id=eq.${id}` },
    { tabela: 'lancamentos', filtro: `veiculo_id=eq.${id}` },
  ], carregar)

  return { ...estado, recarregar: carregar }
}
