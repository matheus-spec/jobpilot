# JobPilot

Plataforma de empregabilidade assistida por IA: perfil profissional, radar de vagas com match explicável,
adaptação de currículo com score ATS, candidaturas, simulação de entrevistas, insights e plano de desenvolvimento.

## Stack

- Next.js 15 (App Router, Server Actions) + React 19 + TypeScript
- PostgreSQL + Prisma
- Tailwind CSS v4, Recharts, Sonner, lucide-react
- Camada de IA plugável: OpenAI opcional, com analisadores determinísticos locais como fallback

## Como rodar

```bash
cp .env.example .env          # ajuste DATABASE_URL e AUTH_SECRET
npm install
npx prisma migrate deploy     # ou `npx prisma migrate dev` em desenvolvimento
npm run dev
```

Dados de demonstração (conta `demo@jobpilot.app` / `jobpilot123`, vagas fictícias marcadas como `isDemo`):

```bash
npm run db:seed
```

Scripts: `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm run db:seed`.

## IA

`OPENAI_API_KEY` é opcional. Com a chave, análises de perfil, vagas, currículo, entrevistas e advisor usam o modelo
configurado em `OPENAI_MODEL`. Sem a chave — ou se a chamada falhar — o sistema usa analisadores determinísticos locais
e sinaliza a origem (`llm` ou `deterministic`) no resultado. Em nenhum caso a IA inventa experiências, empresas,
tecnologias, certificados ou números: ela só reorganiza dados reais do perfil, e requisitos não atendidos aparecem como
observações, nunca como fatos no currículo.

## Fontes de vagas

Apenas APIs públicas e oficiais, configuráveis em `/settings`:

- Greenhouse Job Board API (`https://boards-api.greenhouse.io/v1/boards/{board}/jobs`)
- Remotive API (`https://remotive.com/api/remote-jobs`)

Também é possível cadastrar vagas manualmente. Não há scraping de sites protegidos.

## Match

`src/lib/match/engine.ts` calcula um score 0–100 a partir de dimensões ponderadas (formação, experiência, senioridade,
tecnologias obrigatórias e desejáveis, localização, modalidade, salário, idioma e palavras-chave), retornando skills
correspondentes, lacunas e uma recomendação (`HIGHLY_RECOMMENDED`, `RECOMMENDED`, `EVALUATE`, `LOW_FIT`).

## Estrutura

```
prisma/schema.prisma      modelo de dados completo
src/app/(app)             áreas autenticadas (dashboard, jobs, resumes, applications, interviews, insights, ...)
src/app/actions           Server Actions de persistência
src/lib/ai                AIService, provider OpenAI e fallback determinístico
src/lib/integrations      conectores oficiais de vagas
src/lib/match             engine de compatibilidade
```
