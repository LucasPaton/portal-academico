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
pnpm test:e2e    # Playwright (chromium): migra, semeia, compila e sobe o app na porta 3100 (ou E2E_PORT)
```

## Contas de demonstração

Com `DEMO_MODE=true`, a tela de login mostra os botões **Entrar como Admin / Professor / Aluno**, que entram sem senha:

- `admin@demo.portal`
- `professor@demo.portal`
- `aluno@demo.portal`

O seed cria 1 admin, 3 professores, 30 alunos, 2 cursos, 6 disciplinas e 6 turmas (2027.1), cada uma com 12 aulas, chamada de todos os matriculados, 3 avaliações (pesos 2, 3 e 5), recuperação e dois questionários (um encerrado, já respondido pelos alunos, e um aberto). Há alunos em todas as situações (aprovado, recuperação, aprovado após recuperação, reprovado por nota e reprovado por falta); `aluno@demo.portal` tem uma turma aprovada e outra em recuperação, então o boletim mostra emblemas variados e o painel mostra "Alunos em risco" maior que zero.

## Frequência, notas e boletim

O professor cria aulas por turma e faz a chamada (presente, falta ou justificada); também define avaliações com peso, uma recuperação opcional por turma e lança as notas em uma planilha da turma. O aluno acompanha tudo no **Boletim**, com média, frequência e situação por turma.

Regras de aprovação (limites editáveis por curso):

- Média ponderada ≥ 7,0: aprovado.
- Abaixo disso, vai para recuperação; a nota final é a média entre a média e a prova de recuperação, e o aluno é aprovado com nota final ≥ 5,0.
- Frequência abaixo de 75%: reprovado por falta.

## Questionários

O professor monta questionários de múltipla escolha por turma (2 a 6 alternativas por questão) com prazo até 23:59 (horário de Brasília) da data escolhida. O aluno responde **uma única vez** dentro do prazo, e a correção é automática. Antes do prazo o aluno não recebe o gabarito nem a nota (nem no HTML da página); depois do prazo vê a nota, as próprias respostas e o gabarito. O professor vê o percentual de acerto e a distribuição de respostas por questão, a nota de cada aluno e, depois do prazo, pode **lançar o questionário no boletim** como avaliação com peso (nota = acertos/total × 10).

## Painéis e boletim em PDF

O **Painel** mostra gráficos por papel, com as cores do tema claro ou escuro:

- Admin: alunos por curso e situação de todas as matrículas.
- Professor: média e frequência de cada turma, e a lista de alunos em risco (recuperação ou reprovados).
- Aluno: média e frequência por disciplina.

No **Boletim**, o botão **Baixar PDF** gera o boletim do aluno logado (números em PT-BR). Só o próprio aluno baixa o seu; qualquer outro perfil recebe 404.

## Roteiro

1. **Fundação** ✅ — base, Docker, banco, autenticação, autorização, layout/temas, cadastros do admin, seed, CI.
2. **Frequência e Notas** ✅ — aulas e chamada, avaliações com peso, regras de aprovação, boletim.
3. **Trabalhos e Questionários** — questionários com tentativa única ✅; trabalhos (arquivos, entregas e correção) a seguir.
4. **Comunicação** — fórum por turma, avisos, materiais, notificações, calendário.
5. **IA** — tutor da turma, gerador de questões, alerta de risco, limites de uso.
6. **Painéis, PDF e LGPD** — gráficos por papel ✅, boletim em PDF ✅, arquivamento e anonimização.
7. **Demo pública** — Vercel + Neon, restauração diária, README final com prints.
