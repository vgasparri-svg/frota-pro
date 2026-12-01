// Rotas simples por hash: #/  #/caminhao/<id>  #/relatorio/<id>  #/equipe
export function lerHash() {
  const [, tela = '', id = null] = (window.location.hash || '#/').slice(1).split('/')
  return { tela: tela || 'frota', id }
}

export function ir(tela, id) {
  window.location.hash = tela === 'frota' ? '#/' : `#/${tela}${id ? '/' + id : ''}`
}
