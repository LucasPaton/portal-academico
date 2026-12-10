# Portal Acadêmico — Fase 2: Frequência e Notas — Implementation Plan

**Goal:** Professor registra aulas e faz a chamada, cria avaliações com peso e lança notas; o sistema calcula frequência, média ponderada e situação (aprovado / recuperação / reprovado por nota / reprovado por falta) pelas regras do curso; o aluno vê o próprio boletim.

**Architecture:** Mesmo padrão da Fase 1: regras e autorização em `src/server/` (serviços que recebem `actor: CurrentUser`), Server Actions em `src/app/**/actions.ts` só validam com zod e chamam o serviço via `guard()`. O cálculo da situação é uma função pura (`src/server/standing.ts`) sem banco, testada à parte; os serviços buscam os dados e chamam essa função.

**Tech Stack:** o da Fase 1 (Next.js 16, TS strict, Drizzle, PGlite/Postgres, Better Auth, Tailwind v4 + shadcn, zod, Vitest, Playwright).

**Spec:** `docs/specs/2026-12-10-portal-academico-design.md` (módulos 2 e 3; decisão de implementação 4). Convenções e roteiro: `docs/plans/2026-12-10-fase1-fundacao.md`.

## Global Constraints

- Tudo da Fase 1 continua valendo (TS strict sem `any`; autorização no servidor por papel **e** vínculo; PT-BR; Server Actions como único caminho de escrita; commits só como `LucasPaton <lcspaton@gmail.com>`, sem coautoria nem menção a ferramentas).
- Regras de aprovação (decisão 4 do spec), lidas do curso da turma (`courses.minAverage`, `minRecoveryGrade`, `minAttendancePct`; padrões 7,0 / 5,0 / 75):
  - média ponderada ≥ `minAverage` → **aprovado**; abaixo → **recuperação** (não há reprovação direta por nota);
  - após a prova de recuperação: nota final = (média + recuperação) / 2; ≥ `minRecoveryGrade` → **aprovado**, senão **reprovado por nota**;
  - frequência < `minAttendancePct` % das aulas **dadas** → **reprovado por falta**, independentemente da nota.
- Frequência: falta justificada **não** conta como falta (abono). Aula "dada" para um aluno = aula com chamada registrada para ele (aluno matriculado depois não é penalizado por aulas anteriores).
- Notas de 0 a 10 com até 2 casas; a tela aceita vírgula ("7,5"). Pesos > 0 e ≤ 10.
- Comparações de nota em centésimos inteiros (sem erro de ponto flutuante: 6,995 não vira 7).
- Só o professor dono da turma (ou admin) registra aulas, chamada, avaliações e notas; aluno só lê os **próprios** dados.

## Review Focus

1. Professor lançando chamada ou nota para aluno não matriculado, ou em turma de outro professor, chamando a action direto → negado, nada gravado. (Tasks 3 e 4)
2. Nota digitada como "7,5", "11", "-1" ou "abc" → aceita 7,5; recusa as outras com mensagem PT-BR. (Task 5)
3. Turma sem aulas ou sem avaliações → frequência "—" e situação "Cursando", sem divisão por zero nem reprovação. (Task 2)
4. Média no limite (6,99 / 7,00) e frequência no limite (74,9% / 75%) → classificação exata. (Task 2)
5. Desmatricular aluno que já tem notas ou chamada → recusado com mensagem, sem apagar histórico. (Task 3)

---

### Task 1: Esquema de aulas, chamada, avaliações e notas

**Files:**
- Create: `src/db/schema/grading.ts`, `src/db/schema/grading.test.ts`
- Modify: `src/db/schema/index.ts` (re-exportar), `src/db/test-factories.ts` (fábricas novas)
- Create: migração via `pnpm db:generate` (nova `drizzle/0002_*`)

**Interfaces:**
- Produces (Drizzle, ids `text` com `crypto.randomUUID()` como na Fase 1):
  - `attendanceStatusEnum = pgEnum("attendance_status", ["presente", "falta", "justificada"])`
  - `assessmentKindEnum = pgEnum("assessment_kind", ["regular", "recuperacao"])`
  - `lessons`: `id`, `classId` (FK classes, cascade), `date` (`date`, modo string `YYYY-MM-DD`), `topic` text not null, `createdAt`; índice em `classId`.
  - `attendance`: `id`, `lessonId` (FK lessons, cascade), `studentId` (FK user), `status` not null; `unique(lessonId, studentId)`; índice em `studentId`.
  - `assessments`: `id`, `classId` (FK classes, cascade), `name` text, `kind` default `regular`, `weight` numeric(4,2) default `1.00`, `date` date null; índice em `classId`; índice único parcial: no máximo uma `recuperacao` por turma.
  - `grades`: `id`, `assessmentId` (FK assessments, cascade), `studentId` (FK user), `value` numeric(4,2) not null; `unique(assessmentId, studentId)`; `CHECK (value >= 0 AND value <= 10)`; `CHECK` em `assessments.weight > 0`.
  - Fábricas: `makeLesson(classId, date?)`, `makeAssessment(classId, { kind?, weight? })`.

- [ ] **Step 1: Testes** `grading.test.ts`: chamada duplicada (mesma aula e aluno) rejeitada; nota 10,5 rejeitada pelo CHECK; segunda avaliação `recuperacao` na mesma turma rejeitada; apagar a turma remove aulas, chamada, avaliações e notas.
- [ ] **Step 2:** FAIL → esquema + `pnpm db:generate` → PASS.
- [ ] **Step 3: Commit** `feat: esquema de aulas, chamada, avaliações e notas`

### Task 2: Regras de situação (função pura)

**Files:**
- Create: `src/server/standing.ts`, `src/server/standing.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Rules = { minAverage: number; minRecoveryGrade: number; minAttendancePct: number };
  type StandingInput = {
    rules: Rules;
    assessments: { weight: number; value: number | null }[]; // só as "regular"
    recovery: number | null;                                 // nota da prova de recuperação, se houver
    attendance: { given: number; absences: number };          // absences exclui justificadas
  };
  type Status = "cursando" | "aprovado" | "recuperacao" | "reprovado_nota" | "reprovado_falta";
  type Standing = {
    average: number | null;       // média ponderada, 2 casas (null sem nenhuma nota)
    finalGrade: number | null;    // (média + recuperação)/2 quando houve recuperação
    attendancePct: number | null; // 1 casa; null quando given = 0
    status: Status;
  };
  computeStanding(input: StandingInput): Standing
  statusLabel(s: Status): string // "Cursando" | "Aprovado" | "Recuperação" | "Reprovado por nota" | "Reprovado por falta"
  ```
- Regras de cálculo:
  - média = Σ(nota×peso)/Σ(peso) só das avaliações **com nota**; arredondar para 2 casas (half-up, em centésimos inteiros);
  - `cursando` se alguma avaliação regular ainda não tem nota ou não há avaliações — exceto reprovação por falta, que vale sempre que `given > 0`;
  - com todas as notas: média ≥ mínimo → `aprovado`; senão, sem recuperação → `recuperacao`; com recuperação → final ≥ `minRecoveryGrade` → `aprovado`, senão `reprovado_nota`;
  - `reprovado_falta` tem prioridade sobre qualquer outra situação.

- [ ] **Step 1: Testes** (casos com valores exatos):
  - pesos 2 e 3, notas 6 e 8 → média `7.2`, `aprovado`.
  - notas 6,99 → `recuperacao`; 7,00 → `aprovado` (peso único).
  - média 6, recuperação 4 → final `5`, `aprovado`; recuperação 3,9 → final `4.95`, `reprovado_nota`.
  - 20 aulas, 5 faltas (75%) → não reprova; 6 faltas (70%) com média 9 → `reprovado_falta`.
  - `given: 0` → `attendancePct: null`; sem avaliações → `average: null`, `cursando`.
  - uma avaliação sem nota → `cursando` mesmo com média parcial ≥ 7.
  - pesos 1 e 1, notas 6,99 e 7,00 → (6,99+7,00)/2 = 6,995 → arredonda (half-up) para `7.00` → `aprovado`.
  - média ≥ 7 com nota de recuperação lançada → recuperação ignorada (`finalGrade: null`, `aprovado`).
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat: cálculo de média, frequência e situação do aluno`

### Task 3: Aulas e chamada (serviços)

**Files:**
- Create: `src/server/lessons.ts`, `src/server/lessons.test.ts`
- Modify: `src/server/catalog.ts` (`unenrollStudent` recusa com histórico)

**Interfaces:**
- Consumes: `assertClassAccess`, `canManageClass`, `ForbiddenError` (Fase 1); `lessons`, `attendance` (Task 1).
- Produces:
  - `createLesson(actor, classId, { date: string; topic: string })` — exige `canManageClass`; data `YYYY-MM-DD` válida; tópico 1–200 caracteres.
  - `deleteLesson(actor, lessonId)` — idem (apaga a chamada junto).
  - `listLessons(actor, classId)` — quem acessa a turma; ordem por data desc; cada item com `{ id, date, topic, recorded: number }` (chamadas registradas).
  - `getRollCall(actor, lessonId)` — gestor da turma; alunos matriculados com status atual (`null` se não registrado).
  - `recordAttendance(actor, lessonId, entries: { studentId: string; status: AttendanceStatus }[])` — gestor; todo `studentId` precisa estar matriculado na turma da aula (senão `DomainError("Aluno não matriculado nesta turma")`, nada gravado); upsert em transação.
  - `attendanceSummary(actor, classId, studentId)` → `{ given: number; absences: number; justified: number }` — aluno só para si mesmo (`ForbiddenError` para outro); gestor para qualquer matriculado.
  - `unenrollStudent` passa a lançar `DomainError("Aluno tem notas ou frequência registradas nesta turma")` se houver chamada ou nota dele na turma.

- [ ] **Step 1: Testes:** professor de outra turma em `createLesson`/`recordAttendance` → `ForbiddenError` e nada gravado; aluno não matriculado em `entries` → erro e nenhuma linha; regravar a chamada atualiza (não duplica); `attendanceSummary` conta justificada à parte; aluno pedindo resumo de outro aluno → `ForbiddenError`; `unenrollStudent` com chamada registrada → erro.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat: aulas e chamada por turma`

### Task 4: Avaliações, notas e boletim (serviços)

**Files:**
- Create: `src/server/grades.ts`, `src/server/grades.test.ts`

**Interfaces:**
- Consumes: `computeStanding`, `Standing` (Task 2); `attendanceSummary` (Task 3); tabelas da Task 1.
- Produces:
  - `createAssessment(actor, classId, { name: string; weight: number; kind: "regular" | "recuperacao"; date?: string })` — gestor; segunda recuperação → `DomainError("Esta turma já tem prova de recuperação")`.
  - `deleteAssessment(actor, assessmentId)` — gestor.
  - `recordGrades(actor, assessmentId, entries: { studentId: string; value: number | null }[])` — gestor; aluno precisa estar matriculado; `null` apaga a nota; valor fora de 0–10 → `DomainError("Nota deve estar entre 0 e 10")`; transação.
  - `gradebook(actor, classId)` — gestor; `{ assessments: {id,name,kind,weight}[]; rows: { student: {id,name}; grades: Record<assessmentId, number | null>; standing: Standing }[] }`.
  - `studentStanding(actor, classId, studentId)` → `Standing` + notas por avaliação; aluno só a própria.
  - `reportCard(actor)` — só aluno; uma linha por turma matriculada: `{ classId, subjectName, className, term, professorName, standing }`.
  - Números saem do banco como string (numeric): converter uma vez num helper `toNum`.

- [ ] **Step 1: Testes:** professor de outra turma lançando nota → `ForbiddenError`, nada gravado; nota 11 → erro; `null` apaga; `gradebook` com pesos 2/3 e notas 6/8 → média `7.2`, `aprovado`; aluno abaixo de 7 com recuperação lançada → `finalGrade` e situação corretos; curso com `minAverage` 6 muda a situação (regra lida do curso); `reportCard` de um aluno não traz turmas em que não está matriculado; aluno chamando `gradebook` → `ForbiddenError`.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat: avaliações, notas e boletim com situação`

### Task 5: Telas do professor (aulas, chamada, notas)

**Files:**
- Create: `src/app/(app)/turmas/[id]/aulas/page.tsx`, `src/app/(app)/turmas/[id]/aulas/[lessonId]/page.tsx` (chamada), `src/app/(app)/turmas/[id]/notas/page.tsx`, `src/app/(app)/turmas/[id]/actions.ts`, `src/components/class-tabs.tsx`
- Modify: `src/app/(app)/turmas/[id]/page.tsx` (abas: Alunos · Aulas · Notas), `src/server/action.ts` (helper `grade` para nota com vírgula)

**Interfaces:**
- Consumes: serviços das Tasks 3 e 4.
- Produces: helper `grade(msg)` em `action.ts`: aceita `"7,5"`/`"7.5"`, vazio → `null`, recusa fora de 0–10 com "Nota deve estar entre 0 e 10" e não-número com "Nota inválida" (teste unitário em `src/server/action.test.ts`).
- Telas (todas chamam `requireUser` + checagem pelo serviço; aluno não vê as abas de gestão):
  - Aulas: lista (data, conteúdo, "chamada feita N/M"), diálogo "Nova aula" (data com `<input type="date">`, conteúdo), excluir aula com confirmação.
  - Chamada: uma linha por aluno com três opções (Presente · Falta · Justificada), padrão Presente, botões "Todos presentes" e "Salvar chamada"; toast de sucesso.
  - Notas: grade alunos × avaliações com campos de nota, colunas Média, Freq. e Situação (badge colorido: verde aprovado, âmbar recuperação, rosa reprovado, neutro cursando); diálogo "Nova avaliação" (nome, peso, tipo); salvar por avaliação.

- [ ] **Step 1: Teste** `action.test.ts` do helper `grade` ("7,5" → 7.5; "" → null; "11" e "-1" → erro de faixa; "abc" → "Nota inválida").
- [ ] **Step 2:** FAIL → implementar helper → PASS; montar as telas.
- [ ] **Step 3:** `pnpm build` limpo.
- [ ] **Step 4: Commit** `feat: telas de aulas, chamada e notas do professor`

### Task 6: Telas do aluno e painel

**Files:**
- Create: `src/app/(app)/boletim/page.tsx`
- Modify: `src/lib/navigation.ts` (+ "Boletim" para aluno, ícone `FileText`), `src/lib/navigation.test.ts`, `src/app/(app)/turmas/[id]/page.tsx` (visão do aluno: suas notas, frequência e situação nessa turma), `src/server/dashboard.ts` (+ teste)

**Interfaces:**
- Consumes: `reportCard`, `studentStanding` (Task 4), `statusLabel` (Task 2).
- Boletim: tabela por turma — disciplina, turma, professor, média, recuperação/final quando houver, frequência %, situação (badge). Sem turmas → mensagem vazia.
- Painel do aluno: terceiro cartão "Frequência" = média das frequências das turmas com aula dada (1 casa, "%"); sem aulas → "—". Painel do professor: trocar "Disciplinas" por "Alunos em recuperação" (contagem de matrículas com situação `recuperacao` ou `reprovado_*` nas suas turmas).

- [ ] **Step 1: Testes:** `navigationFor("aluno")` inclui "Boletim" e `navigationFor("professor")` não; `dashboardIndicators` do aluno com 2 turmas (80% e 100%) → "90,0%"; professor com 1 aluno em recuperação → "1".
- [ ] **Step 2:** FAIL → implementar → PASS; telas.
- [ ] **Step 3: Commit** `feat: boletim do aluno e indicadores de frequência`

### Task 7: Seed, e2e e README

**Files:**
- Modify: `src/db/seed.ts`, `e2e/` (novo `e2e/notas.spec.ts`), `README.md`

**Interfaces:**
- Consumes: serviços das Tasks 3 e 4 (o seed usa os serviços, como na Fase 1).
- Seed: para cada turma, 12 aulas em datas de 2027 (fev–abr, determinísticas), chamada de todos os matriculados com ~88% presença (PRNG semeado), 3 avaliações regulares (pesos 2, 3, 5) com notas variadas e recuperação lançada para quem ficou abaixo da média; garantir no seed pelo menos um aluno de cada situação: aprovado, recuperação (sem prova lançada), aprovado após recuperação, reprovado por nota, reprovado por falta. `aluno@demo.portal` deve ter pelo menos uma turma aprovada e uma em recuperação (vitrine do boletim).
- e2e (`DEMO_MODE=true`): professor entra, abre uma turma, faz a chamada de uma nova aula e vê "chamada feita"; professor lança uma nota "8,5" e a média recalcula; aluno abre "Boletim" e vê as situações "Aprovado" e "Recuperação".
- README: tirar o aviso "chega na Fase 2" das regras de aprovação, descrever frequência/notas/boletim e marcar a Fase 2 como concluída no roteiro.

- [ ] **Step 1:** Seed + `pnpm db:seed --force` local sem erro (imprime só contagens).
- [ ] **Step 2:** e2e → PASS (`pnpm test:e2e`).
- [ ] **Step 3: Commit** `chore: seed com frequência e notas, e2e e README da fase 2`
