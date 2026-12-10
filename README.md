# Portal Acadêmico

[![CI](https://github.com/LucasPaton/portal-academico/actions/workflows/ci.yml/badge.svg)](https://github.com/LucasPaton/portal-academico/actions/workflows/ci.yml)

Projeto de portfólio: portal acadêmico web com perfis de administrador, professor e aluno, com notas, frequência e uma IA tutora (nas próximas fases).

## Stack

Next.js 16 (App Router, Server Actions), TypeScript, PostgreSQL com Drizzle ORM, Better Auth, Tailwind CSS 4 + shadcn/ui, Vitest e Playwright, Docker e GitHub Actions.

## Como rodar

### Com Docker

```bash
RUN_SEED=true docker compose up --build
```

No PowerShell:

```powershell
$env:RUN_SEED="true"; docker compose up --build
```

Acesse http://localhost:3000. O `RUN_SEED=true` aplica as migrações e popula dados de demonstração (apaga o banco antes). Sem ele, só as migrações rodam.

### Sem Docker (PGlite embutido)

```bash
pnpm install
export DATABASE_URL=pglite:./.pglite   # PowerShell: $env:DATABASE_URL="pglite:./.pglite"
export BETTER_AUTH_SECRET=troque-isto
export DEMO_MODE=true
pnpm db:migrate
pnpm db:seed --force
pnpm dev
```

Copie `.env.example` para `.env.local` para ver todas as variáveis.

### Testes

```bash
pnpm test        # unitários/integração (PGlite em memória, ou Postgres via DATABASE_URL_TEST)
pnpm test:e2e    # Playwright (chromium): migra, semeia, compila e sobe o app na porta 3100
```

## Contas de demonstração

Com `DEMO_MODE=true`, a tela de login mostra os botões **Entrar como Admin / Professor / Aluno**, que entram sem senha:

- `admin@demo.portal`
- `professor@demo.portal`
- `aluno@demo.portal`

O seed cria 1 admin, 3 professores, 30 alunos, 2 cursos, 6 disciplinas e 6 turmas (2027.1).

## Regras de aprovação (Fase 2: lançamento de notas e frequência)

A lógica de notas e frequência chega na Fase 2; hoje só os limites já ficam gravados por curso (editáveis em Cursos). Regras previstas:

- Média ≥ 7,0: aprovado.
- Abaixo disso, vai para recuperação; a nota final é a média entre a média e a prova de recuperação, e o aluno é aprovado com nota final ≥ 5,0.
- Frequência abaixo de 75%: reprovado por falta.

## Roteiro

1. **Fundação** ✅ — base, Docker, banco, autenticação, autorização, layout/temas, cadastros do admin, seed, CI.
2. **Frequência e Notas** — aulas e chamada, avaliações com peso, regras de aprovação, boletim.
3. **Trabalhos e Questionários** — armazenamento de arquivos, entregas e correção, questionários com tentativa única.
4. **Comunicação** — fórum por turma, avisos, materiais, notificações, calendário.
5. **IA** — tutor da turma, gerador de questões, alerta de risco, limites de uso.
6. **Painéis, PDF e LGPD** — gráficos por papel, boletim em PDF, arquivamento e anonimização.
7. **Demo pública** — Vercel + Neon, restauração diária, README final com prints.
