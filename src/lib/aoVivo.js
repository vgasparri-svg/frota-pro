import { useEffect, useRef } from 'react'
import { supabase } from './supabase'

// Escuta mudanças no banco (Supabase Realtime) e chama onMudou, agrupando rajadas.
// filtros: [{ tabela, filtro }] — filtro no formato do Realtime, ex.: 'empresa_id=eq.<uuid>'.
// As regras de acesso (RLS) valem aqui também: cada um só recebe o que pode ver.
export function useAoVivo(chave, filtros, onMudou) {
  const cb = useRef(onMudou)
  cb.current = onMudou

  useEffect(() => {
    if (!supabase || !chave) return
    let t
    const avisar = () => {
      clearTimeout(t)
      t = setTimeout(() => cb.current?.(), 400)
    }
    let canal = supabase.channel(`frota-${chave}`)
    for (const { tabela, filtro } of filtros) {
      // INSERT/UPDATE com filtro; DELETE sem filtro (o Realtime não filtra exclusões)
      canal = canal
        .on('postgres_changes', { event: 'INSERT', schema: 'frota', table: tabela, filter: filtro }, avisar)
        .on('postgres_changes', { event: 'UPDATE', schema: 'frota', table: tabela, filter: filtro }, avisar)
        .on('postgres_changes', { event: 'DELETE', schema: 'frota', table: tabela }, avisar)
    }
    canal.subscribe()
    // Ao voltar para a aba (ex.: celular desbloqueado), atualiza também
    const onVisivel = () => document.visibilityState === 'visible' && avisar()
    document.addEventListener('visibilitychange', onVisivel)
    return () => {
      clearTimeout(t)
      document.removeEventListener('visibilitychange', onVisivel)
      supabase.removeChannel(canal)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
}
