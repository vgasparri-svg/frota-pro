import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'
import { msgErro } from '../lib/util'

export default function Login() {
  const [modo, setModo] = useState('entrar') // entrar | criar | esqueci
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    setOcupado(true)
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
        if (error) throw error
      } else if (modo === 'criar') {
        const { data, error } = await supabase.auth.signUp({ email, password: senha })
        if (error) throw error
        if (!data.session) toast('Conta criada. Confirme pelo link que chegou no seu e-mail.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
        if (error) throw error
        toast('Enviamos um link para redefinir a senha.')
        setModo('entrar')
      }
    } catch (er) {
      toast(/Invalid login/i.test(er?.message) ? 'E-mail ou senha incorretos.' : msgErro(er))
    }
    setOcupado(false)
  }

  return (
    <div className="login">
      <div className="band">
        <div className="wrap narrow">
          <span className="plate big"><i>BRASIL</i><b>FROTA</b></span>
          <h1 style={{ marginTop: 18 }}>Manutenção e despesas da sua frota, pela placa.</h1>
        </div>
      </div>
      <form className="f card-form" onSubmit={enviar}>
        <h2>{modo === 'entrar' ? 'Entrar' : modo === 'criar' ? 'Criar conta' : 'Recuperar senha'}</h2>
        <label>E-mail<input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {modo !== 'esqueci' && (
          <label>Senha<input id="senha" type="password" required minLength={6} autoComplete={modo === 'criar' ? 'new-password' : 'current-password'} value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        )}
        <button className="btn pri" disabled={ocupado}>{ocupado ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : modo === 'criar' ? 'Criar conta' : 'Enviar link'}</button>
        <div className="fbar small">
          {modo !== 'entrar' && <button type="button" className="lnk dark" onClick={() => setModo('entrar')}>Já tenho conta</button>}
          {modo !== 'criar' && <button type="button" className="lnk dark" onClick={() => setModo('criar')}>Criar conta</button>}
          {modo === 'entrar' && <button type="button" className="lnk dark" onClick={() => setModo('esqueci')}>Esqueci a senha</button>}
        </div>
      </form>
    </div>
  )
}
