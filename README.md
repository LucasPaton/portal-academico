<p align="center"><img src="docs/banner.svg" width="100%" alt="Portal Acadêmico: turmas, chamada, notas e boletim em PDF por papel"></p>

<p align="center">
  <a href="https://github.com/LucasPaton/portal-academico/actions/workflows/ci.yml"><img src="https://github.com/LucasPaton/portal-academico/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Next.js_16-1E3A5F?style=flat-square&logo=nextdotjs&logoColor=F59E0B" alt="Next.js 16">
  <img src="https://img.shields.io/badge/TypeScript-1E3A5F?style=flat-square&logo=typescript&logoColor=F59E0B" alt="TypeScript">
  <img src="https://img.shields.io/badge/PostgreSQL_17-1E3A5F?style=flat-square&logo=postgresql&logoColor=F59E0B" alt="PostgreSQL 17">
  <img src="https://img.shields.io/badge/Playwright-1E3A5F?style=flat-square&logo=playwright&logoColor=F59E0B" alt="Playwright">
</p>

**Um portal onde cada papel (admin, professor e aluno) só enxerga e altera o que é seu, com a regra checada no servidor.**
Reescrita de um portal acadêmico antigo em PHP: frequência, notas, questionários, painéis e boletim em PDF. Sobe com `docker compose up` (ou sem Docker, com PGlite embutido) e tem login de demonstração por papel.

**[Arquitetura](#arquitetura) · [Como rodar](#como-rodar) · [Testes e CI](#testes-e-ci) · [Modelo de dados](docs/modelo-dados.md)**

![Painel do professor com indicadores, gráficos de média e frequência e alunos em risco](docs/capturas/painel-professor.png)

## Visão geral

Projeto de portfólio: reescrita completa de um portal acadêmico antigo em PHP, mantendo o domínio (frequência, notas, turmas, questionários) e refazendo o resto, com foco em segurança. Toda leitura e escrita é autorizada no servidor, checando o papel e o vínculo do usuário com a turma. Roda com um comando via Docker ou sem Docker, com banco PGlite embutido.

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

| Login com contas de demonstração | Boletim do aluno | Tema escuro |
|---|---|---|
| ![Tela de login com botões de demonstração](docs/capturas/login.png) | ![Boletim com média, frequência e situação](docs/capturas/boletim.png) | ![Painel do professor no tema escuro](docs/capturas/painel-professor-escuro.png) |

## O que o projeto demonstra

- **Autorização no servidor:** papel e vínculo checados em `src/server` em toda leitura e escrita; páginas de admin e o PDF do boletim respondem 404 para quem não pode ver.
- **Modelo relacional com regras no banco:** 15 tabelas com `CHECK`, `UNIQUE` composto e índice único parcial ([modelo de dados](docs/modelo-dados.md)).
- **Cálculo de média e frequência sem erro de ponto flutuante**, em centésimos inteiros, com testes à parte.
- **Server Actions finas** com validação zod e tradução de erros do Postgres (SQLSTATE `23505`) para mensagens de domínio.
- **Mesmo esquema em PostgreSQL 17 e PGlite:** roda e testa sem Docker.
- **CI completa:** lint, typecheck, 120 testes contra PostgreSQL real, build, e2e com Playwright e subida do Docker.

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

O modelo de dados (15 tabelas, diagrama ER e restrições) está em [docs/modelo-dados.md](docs/modelo-dados.md).

### Fluxo principal: aluno responde um questionário

```mermaid
sequenceDiagram
    actor A as Aluno
    participant P as Pagina do questionario
    participant SA as Server Action
    participant S as src/server/quizzes.ts
    participant Z as authz.ts
    participant DB as PostgreSQL
    A->>P: abre o questionario
    P->>S: quizForStudent
    S->>Z: requireRole aluno e canAccessClass
    Z->>DB: SELECT classes LEFT JOIN enrollments do usuario
    S->>DB: questoes ordenadas por position
    S-->>P: questoes sem correctIndex antes do prazo
    A->>SA: envia as respostas
    SA->>S: submitQuiz via guard
    S->>Z: mesma checagem de papel e matricula
    S->>S: prazo aberto, uma resposta por questao, indice valido
    S->>S: score = acertos comparando com correct_index
    S->>DB: INSERT quiz_submissions answers e score
    alt ja respondeu
        DB-->>S: erro 23505 unique_violation
        S-->>SA: DomainError "Voce ja respondeu este questionario"
    else primeira tentativa
        DB-->>S: ok
        SA->>SA: revalidatePath
    end
    SA-->>A: ActionResult ok ou mensagem
```

Depois do prazo, o professor usa `publishQuizGrades`: na primeira vez cria uma avaliação regular com o peso escolhido e grava a nota de cada aluno ainda matriculado (`acertos / total × 10`) com upsert em `grades`.

### Detalhes de implementação

- **Autorização em uma consulta:** `canAccessClass` resolve papel e vínculo com um único `SELECT` em `classes` com `LEFT JOIN` na matrícula do próprio usuário; admin passa, professor precisa ser o dono, aluno precisa ter matrícula. Turma ou questionário inexistente vira `ForbiddenError`, para não revelar se o ID existe.
- **Server Actions finas com `guard`:** toda escrita passa por `guard(path, fn)`, que exige sessão, traduz `ForbiddenError` e `DomainError` em mensagem para a tela, registra erros inesperados sem os dados do formulário e chama `revalidatePath`. A entrada é validada com zod antes de chegar ao serviço (nota aceita `7,5` ou `7.5`; campo vazio não vira 0).
- **Upsert em transação:** chamada e notas são salvas com `INSERT ... ON CONFLICT (lesson_id, student_id) DO UPDATE SET status = excluded.status` (e o equivalente em `grades`) dentro de `db.transaction`, junto com a remoção das notas apagadas. Antes, o serviço confere que todos os alunos do lote estão matriculados na turma.
- **Agregação no banco:** a frequência sai de um `GROUP BY lessons.class_id, attendance.student_id, attendance.status` com `count(*)::int`, uma consulta para todas as turmas do boletim; falta justificada não conta como falta.
- **Cálculo da situação sem ponto flutuante:** `computeStanding` (função pura, testada à parte) trabalha em centésimos inteiros, com média ponderada arredondada half-up e comparação exata da frequência, para que 74,96% não vire 75%:

  ```ts
  const cents = (x: number) => Math.round(x * 100);
  const failedAttendance = given > 0 && (given - absences) * 10000 < cents(rules.minAttendancePct) * given;
  const den = graded.reduce((s, a) => s + cents(a.weight), 0);
  const avg100 = den > 0
    ? Math.floor((2 * graded.reduce((s, a) => s + cents(a.value) * cents(a.weight), 0) + den) / (2 * den))
    : null;
  ```

- **Erro do Postgres tratado pelo código SQLSTATE:** `isUniqueViolation` reconhece `23505` tanto no erro do `postgres.js` quanto no `cause` do PGlite, e cada serviço traduz para uma mensagem de domínio ("E-mail já cadastrado", "Você já respondeu este questionário").
- **Driver escolhido pela URL, sem fallback silencioso:** `resolveDriver` aceita `postgres://`, `postgresql://` ou `pglite:<memory|dir>`; valor desconhecido é erro, e `DATABASE_URL` ausente em produção também.
- **Testes contra banco real:** os testes de serviço rodam em PGlite em memória localmente e em PostgreSQL 17 (service container) na CI, com truncamento entre testes.

### Segurança

- **Senhas:** hash feito pelo Better Auth (tabela `account`), mínimo de 8 caracteres, cadastro público desligado (`disableSignUp`). Contas novas recebem senha temporária de 12 caracteres gerada com `crypto.randomInt` e `must_change_password = true`; até trocar, `requireUser` redireciona para `/trocar-senha`. A troca exige a senha atual e revoga as outras sessões.
- **Login:** mensagem única para e-mail inexistente e senha errada; limite de 5 falhas em 15 minutos por IP + e-mail.
- **Usuário arquivado:** um hook em `session.create` recusa a sessão e `userFromHeaders` trata sessão de arquivado como ausente.
- **Autorização no servidor:** papel e vínculo checados em `src/server` em toda leitura e escrita; páginas de admin e o PDF do boletim respondem 404 para quem não pode ver.
- **Dados que não saem do servidor:** antes do prazo, o objeto do questionário entregue ao aluno não contém `correctIndex` nem a nota.
- **SQL parametrizado:** consultas pelo Drizzle; na busca de usuários, `%`, `_` e `\` do termo são escapados antes do `ILIKE`.
- **Login de demonstração:** o endpoint `demoSignIn` não tem rota HTTP e só funciona com `DEMO_MODE=true`.
- **Segredos por variável de ambiente** (`BETTER_AUTH_SECRET`, `DATABASE_URL`); o build usa um valor fictício só na fase `phase-production-build`.
- **PDF do boletim** com `Cache-Control: private, no-store`.

### Stack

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

### Estrutura do projeto

```
src/
  app/          rotas: (auth) login e troca de senha; (app) painel, turmas, boletim, admin
  components/   componentes de interface (shadcn/ui em ui/)
  server/       regras de negócio e autorização, com testes (só action.ts e session.ts dependem do Next)
  db/           esquema Drizzle, driver, migração, seed e utilitários de teste
  lib/          auth, formatação, navegação
drizzle/        migrações SQL
e2e/            testes Playwright
docs/           banner, capturas, modelo de dados, regras de negócio, spec e planos por fase
```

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

As regras de frequência, notas, questionários e boletim estão em [docs/regras-de-negocio.md](docs/regras-de-negocio.md).

## Testes e CI

```bash
pnpm lint        # ESLint
pnpm typecheck   # tipos de rota (next typegen) + tsc
pnpm test        # unitários/integração (PGlite em memória, ou Postgres via DATABASE_URL_TEST)
pnpm test:e2e    # Playwright (chromium): migra, semeia, compila e sobe o app na porta 3100 (ou E2E_PORT)
```

A suíte tem 120 testes em 20 arquivos (Vitest), mais os cenários Playwright em `e2e/`. A CI roda lint, typecheck, testes contra um PostgreSQL 17 de verdade (service container), build, e2e e um teste de subida do Docker com seed que espera `/login` responder.

As capturas do README saem do próprio e2e: `CAPTURAS=1 pnpm test:e2e e2e/capturas.spec.ts` grava em `capturas/` (a CI publica como artifact).

## Decisões técnicas

- **Autorização em `src/server`, não na tela:** cada leitura e escrita checa papel e vínculo, para que um aluno nunca veja dados de outro aluno ou turma. Custo: uma consulta extra de vínculo por operação.
- **Gabarito e nota só depois do prazo, aplicado no serviço:** o objeto devolvido ao aluno nem contém a resposta correta antes disso, então ela não vai no HTML. Custo: duas formas do mesmo objeto para manter.
- **Questionário imutável depois de criado:** respostas guardadas por posição (`integer[]`) não desalinham com questões editadas; para mudar, exclui-se e recria-se. Custo: um erro de digitação obriga a recriar o questionário.
- **Restrições no banco além do zod:** `CHECK`, `UNIQUE` e índice parcial repetem regras que o serviço já valida. Custo: regra em dois lugares; ganho: dado inválido não entra nem por script, seed ou corrida entre requisições.
- **PGlite junto do PostgreSQL:** permite rodar e testar sem Docker, com o mesmo esquema e as mesmas migrações. Custo: PGlite é processo único, serve para desenvolvimento e testes, não para produção.
- **`pdf-lib` no lugar de `@react-pdf/renderer`:** JavaScript puro, sem dependências nativas, roda em ambiente serverless. Custo: layout do PDF desenhado por coordenadas.
- **Rate limit de login em memória:** simples e suficiente para uma instância. Custo: em várias instâncias ou serverless precisaria de banco ou Redis.

## Limitações e próximos passos

- **Rate limit por instância e baseado em `x-forwarded-for`:** sem proxy confiável na frente, o cliente controla esse cabeçalho e pode trocar a chave a cada tentativa. O contador também zera quando o processo reinicia.
- **Prazo fixo em UTC-3:** `dueAtFromDate` assume Brasília sem horário de verão (abolido em 2019); se voltar, o prazo fica uma hora deslocado.
- **Sem paginação** na lista de usuários do admin.
- **LGPD parcial:** `archived_at` já bloqueia sessão e esconde o usuário das listas, mas `anonymized_at` ainda não é usado por nenhum fluxo.
- **Sem demo pública ainda** (fase 7 do roteiro).
- **Testes em paralelo no Windows:** com vários arquivos em paralelo, o Vitest às vezes não resolve o alias `@/` em alguns arquivos; `pnpm vitest run --no-file-parallelism` passa os 120 testes. Na CI (Linux) a suíte passa normalmente.

### Roteiro

1. **Fundação** (concluída): base, Docker, banco, autenticação, autorização, layout/temas, cadastros do admin, seed, CI.
2. **Frequência e Notas** (concluída): aulas e chamada, avaliações com peso, regras de aprovação, boletim.
3. **Trabalhos e Questionários** (parcial): questionários com tentativa única concluídos; trabalhos (arquivos, entregas e correção) a seguir.
4. **Comunicação** (a fazer): fórum por turma, avisos, materiais, notificações, calendário.
5. **IA** (a fazer): tutor da turma, gerador de questões, alerta de risco, limites de uso.
6. **Painéis, PDF e LGPD** (parcial): gráficos por papel e boletim em PDF concluídos; arquivamento e anonimização a fazer.
7. **Demo pública** (a fazer): Vercel + Neon, restauração diária, README final com prints.

## Autor

Lucas Paton — [LinkedIn](https://www.linkedin.com/in/lucas-paton-120620268) · [GitHub](https://github.com/LucasPaton)
