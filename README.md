# FrotaPRO

Controle de manutenção e despesas de frota de caminhões, pela placa.
React + Vite + Supabase, deploy na Vercel. Multi-empresa desde o início.

## O que faz

- **Busca pela placa** (Mercosul ABC1D23 ou antiga ABC-1234) e cadastro de caminhões.
- **Lançamentos** de manutenção e despesa com categoria, valor, data, km, local e **foto do comprovante** (câmera do celular).
- **Descrição por áudio**: botão grande "Gravar áudio" (até 2 min) salvo junto com o lançamento, e botão "Falar a descrição" que transforma a fala em texto onde o celular suporta. O microfone só funciona em HTTPS (Vercel) ou em `localhost`.
- **Leitura do comprovante com IA**: a foto vira valor, data, local e categoria preenchidos (Edge Function + Claude).
- **Relatório por caminhão** por período (mês, 3 meses, ano, tudo), com **PDF** incluindo as fotos e resumo em texto para WhatsApp.
- **Alerta de revisão**: na manutenção, informe "próxima revisão em km"; o caminhão fica marcado faltando 2.000 km ou quando vence.
- **Hodômetro automático**: lançamento com km maior atualiza o km do caminhão.
- **Equipe**: o dono convida motoristas por código; cada motorista só vê e lança nos caminhões atribuídos a ele.

## Papéis

| | Dono | Motorista |
|---|---|---|
| Ver caminhões | todos da empresa | só os atribuídos a ele |
| Cadastrar/editar caminhão | sim | não |
| Lançar despesa/manutenção | sim | sim, nos caminhões dele |
| Editar/excluir lançamento | todos | só os que ele criou |
| Equipe e convites | sim | não |

As regras ficam no banco (RLS do Supabase), não só na tela.

## Como subir (≈15 minutos)

### 1. Supabase
O FrotaPRO fica isolado no schema `frota` e no bucket `frota-comprovantes`, então pode rodar num projeto novo **ou dentro de um projeto que já tem outro app** (como o imovelpro-saas) sem encostar nas tabelas dele.

1. **SQL Editor** → cole e rode todo o `supabase/schema.sql`.
2. **Settings → API → Exposed schemas** (ou Data API → Settings): adicione `frota` à lista e salve. Sem isso o app dá erro de "schema" ao carregar.
3. **Authentication → Providers → Email**: para testar rápido, desligue "Confirm email".
4. **Authentication → URL Configuration → Redirect URLs**: adicione `http://localhost:5173` e, depois, a URL da Vercel do FrotaPRO. Se o projeto é compartilhado, **não troque o Site URL** do outro app.

Observação: num projeto compartilhado os usuários de login (auth) são os mesmos para os dois apps. Quem não for membro de uma empresa do FrotaPRO só vê a tela de boas-vindas, sem acesso a nada.

### 2. Leitura de comprovante com IA (opcional)
Com a [Supabase CLI](https://supabase.com/docs/guides/cli):
```bash
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
supabase functions deploy frota-ler-comprovante
```
Sem isso o app funciona normalmente; só o botão "Ler comprovante com IA" mostra erro.
Custo: cada leitura usa o Claude Haiku, poucos centavos por foto.

### 3. Rodar local
```bash
cp .env.example .env.local   # preencha URL e anon key (Settings → API)
npm install
npm run dev
```

### 4. Vercel
1. Suba esta pasta para um repositório novo no GitHub (ex.: `frota-pro`).
2. Na Vercel: **Add New → Project**, importe o repositório (Vite é detectado sozinho).
3. Em **Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Deploy. Coloque a URL da Vercel em Authentication → URL Configuration no Supabase.

## Primeiro uso
1. O dono cria a conta → "Sou dono da frota" → nome da empresa.
2. Cadastra os caminhões (+ Caminhão ou digitando a placa na busca).
3. Em **Equipe**, copia o convite e manda para cada motorista.
4. O motorista cria a conta → "Sou motorista" → digita o código.
5. O dono atribui cada caminhão ao motorista (em Equipe ou editando o caminhão).

## Estrutura
```
supabase/schema.sql                       tabelas, RLS, RPCs, storage
supabase/functions/frota-ler-comprovante/ Edge Function de leitura com IA
src/App.jsx                               sessão, empresa ativa, rotas (#/…)
src/pages/  Login, Onboarding, Frota, Caminhao, Relatorio, Equipe
src/components/  LancamentoForm, VeiculoForm, ui (Placa, Modal…)
src/lib/  supabase, util (formatos, categorias, períodos), useCaminhao, toast, rota
```

## Próximos passos possíveis
- Média de consumo (km/L) por caminhão a partir dos abastecimentos.
- Lembrete de revisão por WhatsApp/e-mail.
- Exportar CSV/Excel da frota inteira.
- Planos e cobrança para vender para outras transportadoras (a base multi-empresa já existe).
