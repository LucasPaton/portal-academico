# Fase 3 — Questionários: resumo da entrega

Branch `fase-3-questionarios`. Plano: `docs/plans/2026-12-11-fase3-questionarios.md`.

## O que foi feito

- **Esquema** (`src/db/schema/quizzes.ts`, migração `drizzle/0004_lowly_sabra.sql`):
  - `quizzes` (turma, título, prazo `timestamptz`, `assessment_id` opcional com `ON DELETE SET NULL`);
  - `quiz_questions` (posição única por questionário, enunciado, alternativas `text[]`, `correct_index` com CHECK dentro das alternativas);
  - `quiz_submissions` (respostas `integer[]` na ordem das questões, acertos; `UNIQUE(quiz_id, student_id)` garante uma tentativa).
  - Apagar a turma apaga questionários, questões e envios em cascata.
- **Serviço** `src/server/quizzes.ts` (fronteira de autorização, sem imports do Next):
  - `createQuiz` / `deleteQuiz` — só gestor (professor dono ou admin); validação com zod (título 1–100, 1–50 questões, 2–6 alternativas, enunciado 1–1000, alternativa 1–200, correta dentro da faixa, prazo futuro); criação em transação.
  - `listQuizzes` — quem acessa a turma; gestor vê envios/matriculados; aluno vê "enviado" e a nota **só após o prazo**.
  - `quizForStudent` — só aluno matriculado; antes do prazo o objeto não tem `correctIndex` nem nota; depois traz gabarito, respostas e nota.
  - `submitQuiz` — só aluno matriculado; prazo checado no servidor; todas as questões respondidas, alternativas inteiras dentro da faixa; tentativa repetida → "Você já respondeu este questionário" (violação de UNIQUE traduzida).
  - `quizResults` — gestor; % de acerto por questão (1 casa; `null` sem envios), contagem por alternativa e acertos por aluno matriculado.
  - `publishQuizGrades` — gestor, só após o prazo: na primeira vez cria avaliação regular (nome do questionário, peso informado, data do prazo) via `createAssessment`; grava nota = acertos/total × 10 (2 casas) via `recordGrades`. Repetir só regrava as notas.
  - `dueAtFromDate` — data `YYYY-MM-DD` → 23:59:59 de Brasília (UTC-3).
- **Telas** (`src/app/(app)/turmas/[id]/questionarios/`): aba "Questionários" em `ClassTabs`; lista; criação (`novo`, montador com questões e alternativas dinâmicas); página do questionário — gestor vê estatísticas, acertos por aluno e "Lançar no boletim"; aluno responde (com confirmação), vê "Respostas enviadas" e, após o prazo, nota e gabarito. A página da turma do aluno ganhou o botão "Questionários". Ids validados com `z.uuid()`; `ForbiddenError` → `notFound()`; actions validam ids antes do `guard` e sempre devolvem `ActionResult`.
- **Seed**: por turma, "Questionário diagnóstico" encerrado há 7 dias (respondido por todos os matriculados, ~70% de acerto) e "Questionário de revisão" aberto por 30 dias. Prazos relativos à data do seed, para continuarem coerentes com a restauração diária da demo.
- **e2e** `e2e/questionarios.spec.ts`: admin cria questionário numa turma do aluno demo; aluno responde, não vê gabarito, não consegue responder de novo; admin vê 100% de acerto.
- `playwright.config.ts`: porta via `E2E_PORT` (padrão 3100).
- README: seção "Questionários", seed e roteiro atualizados.

## Decisões

- Questionário **imutável** depois de criado (só excluir): respostas guardadas por posição não ficam desalinhadas com questões editadas.
- Respostas em `integer[]` no próprio envio, em vez de uma tabela por resposta: estatísticas são calculadas em memória sobre os envios do questionário (no máximo os alunos de uma turma).
- Prazo por data (até 23:59 de Brasília) com `<input type="date">`, evitando ambiguidade de fuso de `datetime-local` entre navegador e servidor.
- Gabarito e nota só após o prazo (decisão 8 do spec), aplicados no serviço — não só na tela.
- Vínculo com o boletim manual e posterior ao prazo ("Lançar no boletim"), reaproveitando `createAssessment`/`recordGrades` (mesmas validações e autorização). Quem não respondeu fica sem nota; o professor lança na aba Notas.
- O e2e usa o admin como gestor porque as matrículas do seed são sorteadas e não há garantia de turma em comum entre `professor@demo` e `aluno@demo`; a regra professor-dono é coberta nos testes de serviço.

## Em aberto

- `unenrollStudent` não considera envios de questionário como histórico (ainda permite desmatricular quem só respondeu questionário; o envio fica guardado, fora das listas da turma).
- Lançar no boletim não dá 0 automaticamente a quem não respondeu.
- Sem edição de questionário nem reabertura de prazo.
- Gerador de questões por IA (fase de IA) pode alimentar o montador.
- Calendário (módulo 9) ainda não mostra prazos de questionários.

## Verificação

Rodado em 2026-12-11 neste worktree, após `pnpm install`:

| Comando | Resultado |
| --- | --- |
| `pnpm test` | 18 arquivos, 111 testes passando (12 novos em `src/server/quizzes.test.ts`, 3 em `src/db/schema/quizzes.test.ts`) |
| `pnpm typecheck` | sem erros (os tipos `PageProps`/`LayoutProps` vêm do `next build`/`next typegen`; num worktree novo rode `pnpm exec next typegen` antes) |
| `pnpm lint` | sem erros nem avisos |
| `pnpm build` | concluído; rotas novas `/turmas/[id]/questionarios`, `/novo` e `/[quizId]` |
| `E2E_PORT=3101 pnpm test:e2e` (com `.pglite-e2e` apagado antes) | 8 passando, incluindo `questionarios.spec.ts` |

Observação: durante o `next build` do e2e aparece no log "PGlite failed to initialize properly" (PGlite em disco usado por outro processo durante a compilação); o build termina e todos os testes passam. Não vem das telas novas (todas exigem sessão antes de ler o banco), mas vale investigar à parte.
