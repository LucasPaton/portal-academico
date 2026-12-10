# Portal Acadêmico — Fase 1: Fundação — Implementation Plan


**Goal:** Projeto Next.js rodando com Docker + PostgreSQL, login com três papéis, camada de autorização testada, layout com tema claro/escuro e os cadastros do admin (usuários, cursos, disciplinas, turmas, matrículas), com seed e CI verde.

**Architecture:** Next.js (App Router) com Server Components e Server Actions; toda regra de negócio e autorização fica em `src/server/` (funções puras de serviço que recebem o usuário atual), e as Server Actions em `src/app/**/actions.ts` só validam entrada com zod e chamam o serviço. Drizzle ORM sobre PostgreSQL; Better Auth para sessão e senha.

**Tech Stack:** Next.js (última estável), TypeScript strict, pnpm, Tailwind CSS v4 + shadcn/ui + next-themes, Drizzle ORM + drizzle-kit + `postgres` (postgres.js), Better Auth (email/senha), zod, Vitest, Playwright, Docker Compose (PostgreSQL 17), GitHub Actions.

**Spec:** `docs/specs/2026-12-10-portal-academico-design.md`

## Roteiro de fases (cada uma vira um plano próprio)

1. **Fundação** (este plano): base, Docker, banco, auth, autorização, layout/temas, cadastros do admin, seed, CI.
2. **Frequência e Notas:** aulas e chamada, avaliações com peso, regras de aprovação (7,0 / recuperação / 5,0 / 75% das aulas dadas), boletim.
3. **Trabalhos e Questionários:** camada de armazenamento (volume local / Vercel Blob) com download autenticado, entregas e correção, questionários com tentativa única.
4. **Comunicação:** fórum por turma, avisos, materiais, notificações no sistema, calendário.
5. **IA:** cliente compatível com OpenAI (Grok padrão), tutor da turma, gerador de questões, alerta de risco, limites de uso.
6. **Painéis, PDF e LGPD:** gráficos por papel, boletim em PDF, arquivamento e anonimização.
7. **Demo pública:** Vercel + Neon, `DEMO_MODE`, restauração diária, bloqueios da demo, README final com prints/GIF.

## Global Constraints

- TypeScript `strict: true`; sem `any` explícito.
- Toda autorização no servidor: cada leitura e escrita checa papel **e** vínculo (aluno matriculado na turma; professor dono da turma; admin pode tudo).
- Segredos só em variáveis de ambiente; `.env.example` no repo, `.env*` (exceto o example) no `.gitignore`.
- Senhas com hash forte (o do Better Auth); sem senha padrão fixa: usuário criado pelo admin recebe senha temporária aleatória e `mustChangePassword = true`.
- Interface em português do Brasil.
- Papéis exatamente: `admin`, `professor`, `aluno`.
- Padrões de curso: média mínima `7.0`, nota mínima pós-recuperação `5.0`, frequência mínima `75` (%).
- Login de demonstração ("Entrar como…") só existe com `DEMO_MODE=true`.
- Commits só como `LucasPaton <lcspaton@gmail.com>`, sem `Co-Authored-By` nem menção a ferramentas de autoria.
- Tema claro (C): lateral `#1e3a5f`, acento `#f59e0b`, fundo `#fdf8f3`, indicadores azul `#2563eb` / verde `#16a34a` / rosa `#e11d48`, raio 12px. Tema escuro (B): fundo `#09090b`, superfície `#111113`, borda `#27272a`, acento `#34d399`.
- Server Actions são o único caminho de escrita (Next já verifica Origin, cobrindo CSRF); nenhuma rota `GET` altera dados.

## Review Focus

1. Aluno ou professor chamando uma Server Action de admin diretamente (sem passar pela tela) → deve receber erro de permissão, nada gravado. (Task 7)
2. Professor acessando turma de outro professor / aluno acessando turma em que não está matriculado → negado. (Task 5)
3. Usuário com `mustChangePassword` tentando navegar para qualquer página → redirecionado para trocar a senha. (Task 4)
4. Matricular o mesmo aluno duas vezes na mesma turma, ou matricular um professor como aluno → erro claro, sem duplicar. (Tasks 3 e 7)
5. Usuário arquivado (`archivedAt` preenchido) tentando entrar → login recusado. (Task 4)

---

### Task 1: Base do projeto

**Files:**
- Create: projeto via `pnpm create next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm`
- Create: `vitest.config.ts`, `src/lib/utils.test.ts`, `.env.example`, `README.md` (esqueleto)
- Modify: `tsconfig.json` (strict), `package.json` (scripts), `.gitignore`

**Interfaces:**
- Produces: scripts `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck` (`tsc --noEmit`), `pnpm test` (`vitest run`), `pnpm test:e2e` (Playwright); `cn()` em `src/lib/utils.ts` (vem do shadcn init).

- [ ] **Step 1:** Criar o projeto Next.js no repo existente (já contém `docs/`), rodar `pnpm dlx shadcn@latest init` (base color neutral, CSS variables) e adicionar `next-themes`, `zod`, `vitest`, `@vitejs/plugin-react`, `vite-tsconfig-paths`.
- [ ] **Step 2: Teste mínimo** em `src/lib/utils.test.ts`:

```ts
import { cn } from "./utils";
test("cn junta classes e resolve conflito do tailwind", () => {
  expect(cn("p-2", "p-4")).toBe("p-4");
});
```

- [ ] **Step 3:** `pnpm test` → PASS; `pnpm typecheck` → sem erros; `pnpm build` → sucesso.
- [ ] **Step 4:** `.env.example` com `DATABASE_URL=postgres://portal:portal@localhost:5432/portal`, `DATABASE_URL_TEST=postgres://portal:portal@localhost:5432/portal_test`, `BETTER_AUTH_SECRET=troque-isto`, `BETTER_AUTH_URL=http://localhost:3000`, `DEMO_MODE=true`, `AI_BASE_URL=https://api.x.ai/v1`, `AI_API_KEY=`, `AI_MODEL=`. `.gitignore` cobre `.env*` exceto `.env.example`.
- [ ] **Step 5: Commit** `chore: base Next.js + TypeScript + Tailwind + Vitest`

### Task 2: Docker e conexão com o banco

**Files:**
- Create: `docker-compose.yml`, `Dockerfile`, `.dockerignore`, `docker/init-test-db.sql`, `drizzle.config.ts`, `src/db/index.ts`, `src/db/schema/index.ts`, `src/db/db.test.ts`

**Interfaces:**
- Produces: `db` (Drizzle sobre postgres.js) exportado de `src/db/index.ts`; scripts `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:seed`; `docker compose up` sobe `db` (postgres:17, usuário/senha/base `portal`, cria também `portal_test` via `docker/init-test-db.sql`) e `app` (build do Dockerfile, roda migrações + seed se `RUN_SEED=true` e depois `next start`).
- Produces: `vitest.setup.db.ts` (globalSetup) que aplica as migrações em `DATABASE_URL_TEST`; testes de integração usam `src/db/test-utils.ts` → `resetDb(): Promise<void>` (TRUNCATE de todas as tabelas com CASCADE).

- [ ] **Step 1: Teste** `src/db/db.test.ts`: `await db.execute(sql\`select 1 as ok\`)` retorna `ok = 1` (rodando contra `DATABASE_URL_TEST`).
- [ ] **Step 2:** `docker compose up -d db` e `pnpm test` → FAIL (sem `db`).
- [ ] **Step 3:** Implementar `src/db/index.ts`, `drizzle.config.ts` (schema em `src/db/schema`, saída `drizzle/`), globalSetup.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5:** Dockerfile multi-stage (deps → build → runner com `output: "standalone"`); `docker compose up --build` deixa `http://localhost:3000` respondendo 200.
- [ ] **Step 6: Commit** `chore: docker compose com PostgreSQL e Drizzle`

### Task 3: Esquema central

**Files:**
- Create: `src/db/schema/users.ts`, `src/db/schema/academic.ts`, `src/db/schema/academic.test.ts`, migração gerada em `drizzle/`

**Interfaces:**
- Produces (tabelas Drizzle, nomes em inglês no código, rótulos em PT na UI):
  - `roleEnum = pgEnum("role", ["admin","professor","aluno"])`
  - `users`: as colunas que o Better Auth exige + `role` (not null), `mustChangePassword boolean default false`, `archivedAt timestamp null`, `anonymizedAt timestamp null`, `createdAt`.
  - `courses`: `id`, `name` unique, `minAverage numeric(4,2) default 7.00`, `minRecoveryGrade numeric(4,2) default 5.00`, `minAttendancePct integer default 75`.
  - `subjects`: `id`, `courseId` → courses, `name`, `workloadHours integer`; unique (`courseId`,`name`).
  - `classes` (turmas): `id`, `subjectId` → subjects, `professorId` → users, `term text` (ex.: "2027.1"), `name text`; unique (`subjectId`,`term`,`name`).
  - `enrollments`: `id`, `classId` → classes (cascade), `studentId` → users, `enrolledAt`; unique (`classId`,`studentId`).
- Better Auth tabelas auxiliares (`sessions`, `accounts`, `verifications`) ficam em `users.ts`, geradas pelo CLI do Better Auth para Drizzle.

- [ ] **Step 1: Testes** em `academic.test.ts` (com `resetDb()` no `beforeEach`):
  - `"curso novo vem com média 7, recuperação 5 e frequência 75"` → valores `"7.00"`, `"5.00"`, `75`.
  - `"não permite matricular o mesmo aluno duas vezes na turma"` → segundo insert rejeita com violação de unicidade.
  - `"apagar turma apaga as matrículas"` → após delete da turma, `enrollments` da turma = 0.
- [ ] **Step 2:** `pnpm test` → FAIL.
- [ ] **Step 3:** Escrever o esquema, `pnpm db:generate`, aplicar.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5: Commit** `feat: esquema de usuários, cursos, disciplinas, turmas e matrículas`

### Task 4: Autenticação

**Files:**
- Create: `src/lib/auth.ts`, `src/app/api/auth/[...all]/route.ts`, `src/server/session.ts`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/login/actions.ts`, `src/app/(auth)/trocar-senha/page.tsx`, `src/app/(auth)/trocar-senha/actions.ts`, `src/middleware.ts`, `src/server/session.test.ts`

**Interfaces:**
- Consumes: `users` (Task 3).
- Produces:
  - `type CurrentUser = { id: string; name: string; email: string; role: "admin"|"professor"|"aluno"; mustChangePassword: boolean }`
  - `getCurrentUser(): Promise<CurrentUser | null>` e `requireUser(): Promise<CurrentUser>` (redireciona para `/login` se não houver sessão; para `/trocar-senha` se `mustChangePassword`) em `src/server/session.ts`.
  - `loginAsDemo(role)` Server Action — lança erro se `process.env.DEMO_MODE !== "true"`.
- Better Auth com `emailAndPassword`, `additionalFields` para `role` e `mustChangePassword` (não editáveis pelo usuário), adapter Drizzle; hook de login recusa usuário com `archivedAt` não nulo. Middleware só checa presença de cookie (proteção real fica em `requireUser`).

- [ ] **Step 1: Testes** `session.test.ts` (serviço testado sem HTTP, usando a API do Better Auth `auth.api.signInEmail`):
  - `"login com senha certa cria sessão"`.
  - `"login de usuário arquivado é recusado"`.
  - `"loginAsDemo falha quando DEMO_MODE não é true"`.
  - `"trocar senha limpa mustChangePassword"`.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3:** Telas: login (e-mail/senha + três botões "Entrar como Admin / Professor / Aluno" visíveis só com `DEMO_MODE=true`), trocar senha (mínimo 8 caracteres, confirmação).
- [ ] **Step 4: Commit** `feat: login, sessão e troca obrigatória de senha`

### Task 5: Camada de autorização

**Files:**
- Create: `src/server/authz.ts`, `src/server/authz.test.ts`

**Interfaces:**
- Consumes: `CurrentUser`, `requireUser` (Task 4); `classes`, `enrollments` (Task 3).
- Produces:
  - `class ForbiddenError extends Error`
  - `requireRole(user: CurrentUser, ...roles: Role[]): void` — lança `ForbiddenError`.
  - `canAccessClass(user: CurrentUser, classId: string): Promise<boolean>` — admin: sim; professor: só se `classes.professorId === user.id`; aluno: só se matriculado.
  - `assertClassAccess(user, classId): Promise<void>` — lança `ForbiddenError`.
  - `canManageClass(user, classId): Promise<boolean>` — admin ou professor dono (aluno nunca).

- [ ] **Step 1: Testes** (`resetDb` + fábricas simples criando curso/disciplina/turma/usuários):
  - `requireRole(aluno, "admin")` lança `ForbiddenError`; `requireRole(admin, "admin","professor")` não lança.
  - `canAccessClass`: admin → true; professor dono → true; outro professor → false; aluno matriculado → true; aluno não matriculado → false; turma inexistente → false.
  - `canManageClass(alunoMatriculado, turma)` → false.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat: camada de autorização por papel e vínculo com a turma`

### Task 6: Layout e temas

**Files:**
- Create: `src/app/(app)/layout.tsx`, `src/components/app-sidebar.tsx`, `src/components/theme-toggle.tsx`, `src/components/theme-provider.tsx`, `src/lib/navigation.ts`, `src/lib/navigation.test.ts`, `src/app/(app)/painel/page.tsx`
- Modify: `src/app/globals.css` (tokens dos dois temas)

**Interfaces:**
- Produces: `navigationFor(role: Role): { label: string; href: string; icon: string }[]` em `src/lib/navigation.ts`. Itens: admin → Painel, Usuários, Cursos, Disciplinas, Turmas; professor → Painel, Minhas turmas; aluno → Painel, Minhas turmas. (Fases seguintes acrescentam itens.)
- Layout `(app)` chama `requireUser()`; `/painel` mostra "Olá, {nome}" e três cartões de indicador com valores de exemplo por papel (os gráficos reais vêm na Fase 6).

- [ ] **Step 1: Teste** `navigation.test.ts`: aluno não recebe "Usuários"; admin recebe "Usuários" e "Turmas"; todos recebem "Painel" primeiro.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3:** Tokens CSS: `:root` = tema C, `.dark` = tema B (valores da seção Global Constraints), `next-themes` com `attribute="class"` e padrão `system`; botão alterna claro/escuro.
- [ ] **Step 4:** Conferir no navegador (`pnpm dev`) os dois temas no `/painel` em desktop e em 375px de largura.
- [ ] **Step 5: Commit** `feat: layout com barra lateral por papel e temas claro/escuro`

### Task 7: Cadastros do admin

**Files:**
- Create: `src/server/users.ts`, `src/server/catalog.ts` (cursos, disciplinas, turmas, matrículas), testes `src/server/users.test.ts`, `src/server/catalog.test.ts`
- Create: páginas em `src/app/(app)/admin/{usuarios,cursos,disciplinas,turmas}/` (lista + formulário) e `actions.ts` em cada uma; `src/app/(app)/turmas/page.tsx` (lista das turmas do usuário) e `src/app/(app)/turmas/[id]/page.tsx` (detalhe com alunos matriculados)

**Interfaces:**
- Consumes: `requireRole`, `assertClassAccess`, `ForbiddenError` (Task 5).
- Produces (todas recebem `actor: CurrentUser` como 1º parâmetro e chamam `requireRole(actor, "admin")`, exceto as de leitura indicadas):
  - `createUser(actor, input: { name; email; role }) : Promise<{ user; temporaryPassword: string }>` — senha aleatória de 12 caracteres, `mustChangePassword = true`; e-mail duplicado → erro "E-mail já cadastrado".
  - `updateUser(actor, id, input: { name?; role? })`, `listUsers(actor, filter?: { role?; q? })`.
  - `createCourse`, `updateCourse` (aceita `minAverage`, `minRecoveryGrade`, `minAttendancePct`; valida 0–10 e 0–100), `createSubject`, `createClass(actor, { subjectId; professorId; term; name })` — `professorId` precisa ter papel `professor`.
  - `enrollStudent(actor, classId, studentId)` — `studentId` precisa ter papel `aluno`; já matriculado → erro "Aluno já matriculado nesta turma". `unenrollStudent(actor, classId, studentId)`.
  - `listMyClasses(actor)` (qualquer papel: admin vê todas, professor as suas, aluno as matriculadas) e `getClassDetail(actor, classId)` (usa `assertClassAccess`).
- Server Actions validam com zod e devolvem `{ ok: true } | { ok: false; error: string }`; a senha temporária aparece uma única vez na tela após criar.

- [ ] **Step 1: Testes** `users.test.ts`:
  - `createUser` por aluno ou professor → `ForbiddenError`, e nenhum usuário novo no banco.
  - `createUser` por admin → `temporaryPassword` com 12 caracteres e `mustChangePassword === true`.
  - e-mail repetido → erro `"E-mail já cadastrado"`.
- [ ] **Step 2: Testes** `catalog.test.ts`:
  - `createClass` com `professorId` de um aluno → erro.
  - `enrollStudent` de um professor → erro; matrícula repetida → `"Aluno já matriculado nesta turma"`.
  - `updateCourse` com `minAverage: 11` → erro de validação.
  - `listMyClasses(professor)` não retorna turma de outro professor; `getClassDetail(alunoNaoMatriculado, turma)` → `ForbiddenError`.
- [ ] **Step 3:** FAIL → implementar serviços → PASS.
- [ ] **Step 4:** Telas (tabela com busca + formulário em diálogo, componentes shadcn: table, dialog, form, input, select, badge, toast/sonner).
- [ ] **Step 5: Commit** `feat: cadastros do admin e listagem de turmas por papel`

### Task 8: Seed, e2e e CI

**Files:**
- Create: `src/db/seed.ts`, `playwright.config.ts`, `e2e/login.spec.ts`, `.github/workflows/ci.yml`
- Modify: `README.md`

**Interfaces:**
- Consumes: serviços da Task 7 (o seed usa as mesmas funções, com um ator admin de sistema).
- Produces: seed idempotente (apaga e recria) com: 1 admin (`admin@demo.portal`), 3 professores, 30 alunos com nomes brasileiros realistas, 1 curso "Ciência da Computação" e 1 "Técnico em Informática", 6 disciplinas, 6 turmas do termo "2027.1", cada aluno em 2–4 turmas. Contas de demo: `admin@demo.portal`, `professor@demo.portal`, `aluno@demo.portal` com senhas aleatórias (o login de demo não usa senha).

- [ ] **Step 1: e2e** `e2e/login.spec.ts` (com `DEMO_MODE=true`):
  - "Entrar como Aluno" → vê "Minhas turmas" e **não** vê "Usuários".
  - "Entrar como Admin" → abre Usuários e vê a tabela.
  - Aluno acessando `/admin/usuarios` pela URL → página de acesso negado.
- [ ] **Step 2:** `pnpm db:seed && pnpm test:e2e` → PASS.
- [ ] **Step 3:** `ci.yml`: em push/PR na `main`; serviço `postgres:17`; jobs: `pnpm install --frozen-lockfile`, `lint`, `typecheck`, `test` (com `DATABASE_URL_TEST`), `build`, e2e com Playwright (chromium) após migrar e semear. Permissões `contents: read`.
- [ ] **Step 4:** README: o que é, stack, `docker compose up` (com `RUN_SEED=true`), contas de demo, selo do CI, roteiro das fases.
- [ ] **Step 5:** Criar o repo `LucasPaton/portal-academico` público e dar push; CI verde.
- [ ] **Step 6: Commit** `chore: seed, testes e2e e CI`
