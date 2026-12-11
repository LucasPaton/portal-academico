# Portal Acadêmico — Painéis com gráficos e Boletim em PDF — Implementation Plan

**Goal:** módulos 8 (painéis com gráficos por papel) e 10 (boletim em PDF do aluno) do spec.

**Architecture:** mesmo padrão das fases 1 e 2. Os dados dos gráficos vêm de serviços em `src/server/` que recebem `actor: CurrentUser`; a situação continua vindo de `computeStanding`. Os gráficos são um componente cliente fino (shadcn `chart` sobre Recharts) que recebe só dados serializáveis. O PDF é gerado no servidor com `pdf-lib` (JS puro, roda em serverless) numa rota autenticada.

**Spec:** `docs/specs/2026-12-10-portal-academico-design.md` (módulos 8 e 10). Convenções: `docs/plans/2026-12-10-fase2-frequencia-notas.md`.

## Global Constraints

- Sem mudança de esquema nem migração.
- Sem N+1: a situação de várias turmas sai de um número fixo de consultas.
- Cores só pelos tokens `--chart-*` (temas claro e escuro); um eixo por gráfico (média 0–10 e frequência 0–100% em gráficos separados).
- Números em PT-BR (`7,5`, `90,0%`) na tela e no PDF.
- PDF só para o aluno logado e só com os próprios dados; qualquer outro caso → 404.

## Review Focus

1. Professor ou admin acessando `/boletim/pdf` → 404; sem sessão → redireciona ao login. (Task 3)
2. Professor vê só as próprias turmas nos gráficos e na lista de alunos em risco. (Task 1)
3. Turma sem aulas ou notas → valor ausente no gráfico, sem divisão por zero. (Task 1)

---

### Task 1: Serviço de dados dos painéis

**Files:** `src/server/grades.ts` (novo `classStandings`, `reportCard` passa a usá-lo), `src/server/dashboard.ts` (novo `dashboardCharts`; "Alunos em risco" usa o mesmo cálculo), testes.

- `classStandings(classIds, studentId?)`: uma linha por matrícula com turma, curso, aluno e situação; 5 consultas no total, qualquer quantidade de turmas. Sem autorização (quem chama escolhe as turmas).
- `dashboardCharts(u)`:
  - admin: alunos (distintos) por curso; distribuição das matrículas por situação.
  - professor: média das médias e frequência média por turma; lista de alunos em risco (recuperação ou reprovado).
  - aluno: média e frequência por disciplina (a partir de `reportCard`).

### Task 2: Gráficos em `/painel`

**Files:** `src/components/ui/chart.tsx` (shadcn), `src/app/(app)/painel/charts.tsx`, `src/app/(app)/painel/page.tsx`.

### Task 3: Boletim em PDF

**Files:** `src/server/report-pdf.ts` (linhas do boletim + geração), `src/app/(app)/boletim/pdf/route.ts`, botão "Baixar PDF" em `/boletim`, testes do gerador e da rota.

### Task 4: e2e, README, verificação

- `playwright.config.ts`: porta por `E2E_PORT`.
- e2e: aluno baixa o PDF.
- README: lista de funcionalidades.
- `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `E2E_PORT=3102 pnpm test:e2e`.
