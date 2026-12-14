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

## Modelo de dados (PostgreSQL)

15 tabelas definidas em `src/db/schema` (Drizzle) e materializadas pelas migrações SQL em `drizzle/`. O mesmo SQL roda no PostgreSQL 17 e no PGlite (Postgres compilado para WebAssembly), então as regras abaixo valem nos dois.

```mermaid
erDiagram
    USER ||--o{ SESSION : "CASCADE"
    USER ||--o{ ACCOUNT : "CASCADE, guarda o hash"
    COURSES ||--o{ SUBJECTS : "tem"
    SUBJECTS ||--o{ CLASSES : "oferecida em"
    USER ||--o{ CLASSES : "professor_id"
    CLASSES ||--o{ ENROLLMENTS : "CASCADE"
    USER ||--o{ ENROLLMENTS : "student_id"
    CLASSES ||--o{ LESSONS : "CASCADE"
    LESSONS ||--o{ ATTENDANCE : "CASCADE"
    USER ||--o{ ATTENDANCE : "student_id"
    CLASSES ||--o{ ASSESSMENTS : "CASCADE"
    ASSESSMENTS ||--o{ GRADES : "CASCADE"
    USER ||--o{ GRADES : "student_id"
    CLASSES ||--o{ QUIZZES : "CASCADE"
    ASSESSMENTS |o--o| QUIZZES : "assessment_id, SET NULL"
    QUIZZES ||--o{ QUIZ_QUESTIONS : "CASCADE"
    QUIZZES ||--o{ QUIZ_SUBMISSIONS : "CASCADE"
    USER ||--o{ QUIZ_SUBMISSIONS : "student_id"

    USER {
        text id PK
        text email UK
        role role "enum admin, professor, aluno"
        boolean must_change_password
        timestamp archived_at
        timestamp anonymized_at
    }
    SESSION {
        text id PK
        text token UK
        text user_id FK
        timestamp expires_at
    }
    ACCOUNT {
        text id PK
        text user_id FK
        text provider_id
        text password "hash"
    }
    VERIFICATION {
        text id PK
        text identifier
        timestamp expires_at
    }
    COURSES {
        text id PK
        text name UK
        numeric min_average "padrao 7.00"
        numeric min_recovery_grade "padrao 5.00"
        int min_attendance_pct "padrao 75"
    }
    SUBJECTS {
        text id PK
        text course_id FK
        text name "UNIQUE com course_id"
        int workload_hours
    }
    CLASSES {
        text id PK
        text subject_id FK
        text professor_id FK
        text term
        text name "UNIQUE subject_id, term, name"
    }
    ENROLLMENTS {
        text id PK
        text class_id FK
        text student_id FK "UNIQUE com class_id"
    }
    LESSONS {
        text id PK
        text class_id FK
        date date
        text topic
    }
    ATTENDANCE {
        text id PK
        text lesson_id FK
        text student_id FK "UNIQUE com lesson_id"
        attendance_status status "enum presente, falta, justificada"
    }
    ASSESSMENTS {
        text id PK
        text class_id FK
        assessment_kind kind "enum regular, recuperacao"
        numeric weight "CHECK maior que 0 e ate 10"
        date date
    }
    GRADES {
        text id PK
        text assessment_id FK
        text student_id FK "UNIQUE com assessment_id"
        numeric value "CHECK entre 0 e 10"
    }
    QUIZZES {
        text id PK
        text class_id FK
        text title
        timestamptz due_at
        text assessment_id FK
    }
    QUIZ_QUESTIONS {
        text id PK
        text quiz_id FK
        int position "UNIQUE com quiz_id"
        text prompt
        text_array options
        int correct_index "CHECK dentro de options"
    }
    QUIZ_SUBMISSIONS {
        text id PK
        text quiz_id FK
        text student_id FK "UNIQUE com quiz_id"
        int_array answers
        int score
        timestamptz submitted_at
    }
```

O que o banco garante sozinho, sem depender da aplicação:

- **Tipos enumerados nativos:** `CREATE TYPE role`, `attendance_status` e `assessment_kind` como `ENUM`, em vez de texto livre.
- **`CHECK` com função de array:** `quiz_questions_correct_in_range` exige `correct_index >= 0 and correct_index < cardinality(options)`, ou seja, o gabarito precisa apontar para uma alternativa que existe no `text[]`.
- **Índice único parcial:** `CREATE UNIQUE INDEX assessments_one_recovery_per_class ON assessments (class_id) WHERE kind = 'recuperacao'` permite várias avaliações regulares, mas só uma recuperação por turma.
- **Faixas numéricas:** `grades.value` é `numeric(4,2)` com `CHECK` de 0 a 10 e `assessments.weight` com `CHECK` de 0 (exclusivo) a 10. `numeric` em vez de `float` evita erro de arredondamento binário em nota.
- **Unicidade composta como regra de negócio:** uma matrícula por aluno e turma, uma chamada por aluno e aula, uma nota por aluno e avaliação e um envio por aluno e questionário. É essa última `UNIQUE (quiz_id, student_id)` que garante a tentativa única, mesmo com dois envios simultâneos.
- **Arrays em vez de tabelas filhas:** `options text[]` e `answers integer[]` guardam alternativas e respostas por posição; como o questionário é imutável depois de criado, a posição não muda.
- **Índices B-tree nas chaves estrangeiras mais consultadas** (`student_id` em matrículas, chamada, notas e envios; `class_id` em aulas, avaliações e questionários; `professor_id` em turmas), já que o Postgres não indexa FK automaticamente.
- **`timestamptz` no prazo:** `due_at` guarda o instante absoluto; o prazo informado como data vira `23:59:59-03:00` (Brasília) no serviço.

## Fluxo principal: aluno responde um questionário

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

## Detalhes de implementação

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

## Segurança

- **Senhas:** hash feito pelo Better Auth (tabela `account`), mínimo de 8 caracteres, cadastro público desligado (`disableSignUp`). Contas novas recebem senha temporária de 12 caracteres gerada com `crypto.randomInt` e `must_change_password = true`; até trocar, `requireUser` redireciona para `/trocar-senha`. A troca exige a senha atual e revoga as outras sessões.
- **Login:** mensagem única para e-mail inexistente e senha errada; limite de 5 falhas em 15 minutos por IP + e-mail.
- **Usuário arquivado:** um hook em `session.create` recusa a sessão e `userFromHeaders` trata sessão de arquivado como ausente.
- **Autorização no servidor:** papel e vínculo checados em `src/server` em toda leitura e escrita; páginas de admin e o PDF do boletim respondem 404 para quem não pode ver.
- **Dados que não saem do servidor:** antes do prazo, o objeto do questionário entregue ao aluno não contém `correctIndex` nem a nota.
- **SQL parametrizado:** consultas pelo Drizzle; na busca de usuários, `%`, `_` e `\` do termo são escapados antes do `ILIKE`.
- **Login de demonstração:** o endpoint `demoSignIn` não tem rota HTTP e só funciona com `DEMO_MODE=true`.
- **Segredos por variável de ambiente** (`BETTER_AUTH_SECRET`, `DATABASE_URL`); o build usa um valor fictício só na fase `phase-production-build`.
- **PDF do boletim** com `Cache-Control: private, no-store`.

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

A suíte tem 120 testes em 20 arquivos (Vitest), mais os cenários Playwright em `e2e/`. A CI roda lint, typecheck, testes contra um PostgreSQL 17 de verdade (service container), build, e2e e um teste de subida do Docker com seed que espera `/login` responder.

## Estrutura do projeto

```
src/
  app/          rotas: (auth) login e troca de senha; (app) painel, turmas, boletim, admin
  components/   componentes de interface (shadcn/ui em ui/)
  server/       regras de negócio e autorização, com testes (só action.ts e session.ts dependem do Next)
  db/           esquema Drizzle, driver, migração, seed e utilitários de teste
  lib/          auth, formatação, navegação
drizzle/        migrações SQL
e2e/            testes Playwright
docs/           spec de design e planos por fase
```

## Decisões técnicas

- **Autorização em `src/server`, não na tela:** cada leitura e escrita checa papel e vínculo, para que um aluno nunca veja dados de outro aluno ou turma. Custo: uma consulta extra de vínculo por operação.
- **Gabarito e nota só depois do prazo, aplicado no serviço:** o objeto devolvido ao aluno nem contém a resposta correta antes disso, então ela não vai no HTML. Custo: duas formas do mesmo objeto para manter.
- **Questionário imutável depois de criado:** respostas guardadas por posição (`integer[]`) não desalinham com questões editadas; para mudar, exclui-se e recria-se. Custo: um erro de digitação obriga a recriar o questionário.
- **Restrições no banco além do zod:** `CHECK`, `UNIQUE` e índice parcial repetem regras que o serviço já valida. Custo: regra em dois lugares; ganho: dado inválido não entra nem por script, seed ou corrida entre requisições.
- **PGlite junto do PostgreSQL:** permite rodar e testar sem Docker, com o mesmo esquema e as mesmas migrações. Custo: PGlite é processo único, serve para desenvolvimento e testes, não para produção.
- **`pdf-lib` no lugar de `@react-pdf/renderer`:** JavaScript puro, sem dependências nativas, roda em ambiente serverless. Custo: layout do PDF desenhado por coordenadas.
- **Rate limit de login em memória:** simples e suficiente para uma instância. Custo: em várias instâncias ou serverless precisaria de banco ou Redis.

## Limitações conhecidas

- **Rate limit por instância e baseado em `x-forwarded-for`:** sem proxy confiável na frente, o cliente controla esse cabeçalho e pode trocar a chave a cada tentativa. O contador também zera quando o processo reinicia.
- **Prazo fixo em UTC-3:** `dueAtFromDate` assume Brasília sem horário de verão (abolido em 2019); se voltar, o prazo fica uma hora deslocado.
- **Sem paginação** na lista de usuários do admin.
- **LGPD parcial:** `archived_at` já bloqueia sessão e esconde o usuário das listas, mas `anonymized_at` ainda não é usado por nenhum fluxo.
- **Sem demo pública ainda** (fase 7 do roteiro).
- **Testes em paralelo no Windows:** com vários arquivos em paralelo, o Vitest às vezes não resolve o alias `@/` em alguns arquivos; `pnpm vitest run --no-file-parallelism` passa os 120 testes. Na CI (Linux) a suíte passa normalmente.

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
