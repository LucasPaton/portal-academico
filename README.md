# Portal Acadêmico

Portal acadêmico web para administradores, professores e alunos: turmas, frequência, notas, questionários, painéis e boletim em PDF.

[![CI](https://github.com/LucasPaton/portal-academico/actions/workflows/ci.yml/badge.svg)](https://github.com/LucasPaton/portal-academico/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)

## Sobre

Projeto de portfólio: reescrita completa de um portal acadêmico antigo em PHP, mantendo o domínio (frequência, notas, turmas, questionários) e refazendo o resto, com foco em segurança. Toda leitura e escrita é autorizada no servidor, checando o papel e o vínculo do usuário com a turma. Roda com um comando via Docker ou sem Docker, com banco PGlite embutido.

## Funcionalidades

**Administrador**
- Cadastro de usuários, cursos, disciplinas e turmas, e matrícula de alunos.
- Painel com alunos por curso e situação de todas as matrículas.
- Limites de aprovação editáveis por curso.

**Professor**
- Aulas por turma e chamada (presente, falta ou justificada).
- Avaliações com peso, recuperação opcional e planilha de notas da turma.
- Questionários de múltipla escolha com correção automática, estatísticas por questão e lançamento no boletim.
- Painel com média e frequência das turmas e lista de alunos em risco.

**Aluno**
- Boletim com média, frequência e situação por turma, e download em PDF.
- Questionários respondidos uma única vez, com nota e gabarito só depois do prazo.
- Painel com média e frequência por disciplina.

**Transversal:** tema claro e escuro, troca de senha obrigatória no primeiro acesso, limite de tentativas de login (5 falhas em 15 minutos) e login de demonstração sem senha com `DEMO_MODE=true`.

## Arquitetura

```mermaid
flowchart LR
    B[Navegador] --> A[Next.js App Router<br/>Server Components e Server Actions]
    A --> S[src/server<br/>regras e autorização]
    A --> BA[Better Auth<br/>sessão]
    S --> D[Drizzle ORM]
    BA --> D
    D --> P[(PostgreSQL ou PGlite)]
```

- As páginas são Server Components; as escritas são Server Actions que só validam a entrada (zod) e chamam a camada `src/server`.
- `src/server` é a fronteira de autorização: cada função checa papel e vínculo (aluno matriculado, professor dono da turma, admin) antes de ler ou gravar.
- Better Auth cuida de sessão e login; o Drizzle acessa o banco.
- O driver escolhe PostgreSQL (`postgres://`) ou PGlite (`pglite:<dir|memory>`) pela `DATABASE_URL`.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Actions), React 19 |
| Linguagem | TypeScript |
| Banco | PostgreSQL 17, PGlite (embutido, sem Docker) |
| ORM e migrações | Drizzle ORM e drizzle-kit |
| Autenticação | Better Auth |
| Interface | Tailwind CSS 4, shadcn/ui, next-themes |
| Gráficos e PDF | Recharts 3, pdf-lib |
| Validação | zod |
| Testes | Vitest, Playwright |
| Infra | Docker Compose, GitHub Actions |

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

### Contas de demonstração

Com `DEMO_MODE=true`, a tela de login mostra os botões **Entrar como Admin / Professor / Aluno**, que entram sem senha:

- `admin@demo.portal`
- `professor@demo.portal`
- `aluno@demo.portal`

O seed cria 1 admin, 3 professores, 30 alunos, 2 cursos, 6 disciplinas e 6 turmas (2027.1), cada uma com 12 aulas, chamada de todos os matriculados, 3 avaliações (pesos 2, 3 e 5), recuperação e dois questionários (um encerrado, já respondido pelos alunos, e um aberto). Há alunos em todas as situações (aprovado, recuperação, aprovado após recuperação, reprovado por nota e reprovado por falta); `aluno@demo.portal` tem uma turma aprovada e outra em recuperação, então o boletim mostra emblemas variados e o painel mostra "Alunos em risco" maior que zero.

## Regras de negócio

### Frequência, notas e boletim

O professor cria aulas por turma e faz a chamada; também define avaliações com peso, uma recuperação opcional por turma e lança as notas em uma planilha da turma. O aluno acompanha tudo no **Boletim**, com média, frequência e situação por turma.

Regras de aprovação (limites editáveis por curso):

- Média ponderada ≥ 7,0: aprovado.
- Abaixo disso, vai para recuperação; a nota final é a média entre a média e a prova de recuperação, e o aluno é aprovado com nota final ≥ 5,0.
- Frequência abaixo de 75%: reprovado por falta.

### Questionários

O professor monta questionários de múltipla escolha por turma (2 a 6 alternativas por questão) com prazo até 23:59 (horário de Brasília) da data escolhida. O aluno responde **uma única vez** dentro do prazo, e a correção é automática. Antes do prazo o aluno não recebe o gabarito nem a nota (nem no HTML da página); depois do prazo vê a nota, as próprias respostas e o gabarito. O professor vê o percentual de acerto e a distribuição de respostas por questão, a nota de cada aluno e, depois do prazo, pode **lançar o questionário no boletim** como avaliação com peso (nota = acertos/total × 10).

### Painéis e boletim em PDF

O **Painel** mostra gráficos por papel, com as cores do tema claro ou escuro:

- Admin: alunos por curso e situação de todas as matrículas.
- Professor: média e frequência de cada turma, e a lista de alunos em risco (recuperação ou reprovados).
- Aluno: média e frequência por disciplina.

No **Boletim**, o botão **Baixar PDF** gera o boletim do aluno logado (números em PT-BR). Só o próprio aluno baixa o seu; qualquer outro perfil recebe 404.

## Testes

```bash
pnpm lint        # ESLint
pnpm typecheck   # tipos de rota (next typegen) + tsc
pnpm test        # unitários/integração (PGlite em memória, ou Postgres via DATABASE_URL_TEST)
pnpm test:e2e    # Playwright (chromium): migra, semeia, compila e sobe o app na porta 3100 (ou E2E_PORT)
```

A CI roda lint, typecheck, testes, build, e2e e um teste de subida do Docker com seed.

## Estrutura do projeto

```
src/
  app/          rotas: (auth) login e troca de senha; (app) painel, turmas, boletim, admin
  components/   componentes de interface (shadcn/ui em ui/)
  server/       regras de negócio e autorização (sem imports do Next), com testes
  db/           esquema Drizzle, driver, migração, seed e utilitários de teste
  lib/          auth, formatação, navegação
drizzle/        migrações SQL
e2e/            testes Playwright
docs/           spec de design e planos por fase
```

## Decisões técnicas

- **Autorização em `src/server`, não na tela:** cada leitura e escrita checa papel e vínculo, para que um aluno nunca veja dados de outro aluno ou turma.
- **Gabarito e nota só depois do prazo, aplicado no serviço:** o objeto devolvido ao aluno nem contém a resposta correta antes disso, então ela não vai no HTML.
- **Questionário imutável depois de criado:** respostas guardadas por posição não desalinham com questões editadas; para mudar, exclui-se e recria-se.
- **PGlite junto do PostgreSQL:** permite rodar e testar sem Docker, com o mesmo esquema e as mesmas migrações.
- **`pdf-lib` no lugar de `@react-pdf/renderer`:** JavaScript puro, sem dependências nativas, roda em ambiente serverless.
- **Rate limit de login em memória:** simples e suficiente para uma instância; em várias instâncias precisaria de banco ou Redis.

## Roteiro

1. **Fundação** (concluída): base, Docker, banco, autenticação, autorização, layout/temas, cadastros do admin, seed, CI.
2. **Frequência e Notas** (concluída): aulas e chamada, avaliações com peso, regras de aprovação, boletim.
3. **Trabalhos e Questionários** (parcial): questionários com tentativa única concluídos; trabalhos (arquivos, entregas e correção) a seguir.
4. **Comunicação** (a fazer): fórum por turma, avisos, materiais, notificações, calendário.
5. **IA** (a fazer): tutor da turma, gerador de questões, alerta de risco, limites de uso.
6. **Painéis, PDF e LGPD** (parcial): gráficos por papel e boletim em PDF concluídos; arquivamento e anonimização a fazer.
7. **Demo pública** (a fazer): Vercel + Neon, restauração diária, README final com prints.

## Autor

Lucas Paton — [LinkedIn](https://www.linkedin.com/in/lucas-paton-120620268) · [GitHub](https://github.com/LucasPaton)
