# Portal Acadêmico — Fase 3: Questionários — Plano

**Goal:** professor monta questionários de múltipla escolha por turma; aluno responde uma vez, dentro do prazo; correção automática; estatística de acerto por questão; o professor pode lançar a nota do questionário como avaliação no boletim.

**Spec:** `docs/specs/2026-12-10-portal-academico-design.md` (módulo 5; decisão 8). Convenções: `docs/plans/2026-12-10-fase2-frequencia-notas.md`.

## Regras

- Só o gestor da turma (professor dono ou admin) cria, apaga e vê resultados; aluno só vê questionários das turmas em que está matriculado e só as próprias respostas.
- Questionário é imutável depois de criado (só apagar): evita respostas desalinhadas com questões editadas.
- 1 a 50 questões; 2 a 6 alternativas por questão; uma correta.
- Prazo informado como data: vale até 23:59 (horário de Brasília) daquele dia; precisa ser futuro na criação.
- Uma tentativa por aluno (UNIQUE no banco); envio depois do prazo é recusado no servidor; toda questão precisa de resposta.
- Antes do prazo o aluno **nunca** recebe o gabarito nem a nota (nem no HTML): só "respostas enviadas". Depois do prazo vê nota, suas respostas e o gabarito (decisão 8 do spec).
- Estatística: % de acerto por questão (1 casa) e contagem por alternativa, sobre os envios.
- Lançar no boletim: só após o prazo; cria uma avaliação regular (nome do questionário, peso escolhido) e grava nota = acertos/total × 10 (2 casas) para quem respondeu. Repetir atualiza as notas. Quem não respondeu fica sem nota (o professor lança na aba Notas).

## Tarefas

1. **Esquema** `src/db/schema/quizzes.ts`: `quizzes` (turma, título, prazo, avaliação vinculada opcional), `quiz_questions` (posição, enunciado, alternativas `text[]`, índice correto com CHECK), `quiz_submissions` (aluno, respostas `integer[]` na ordem das questões, acertos; UNIQUE(quiz, aluno)). Migração com `pnpm db:generate`. Testes do esquema.
2. **Serviço** `src/server/quizzes.ts` (TDD): `createQuiz`, `deleteQuiz`, `listQuizzes`, `quizForStudent`, `submitQuiz`, `quizResults`, `publishQuizGrades`.
3. **Actions e telas:** aba "Questionários" em `ClassTabs`; lista, criação, resultados (gestor); lista, resposta e resultado (aluno); link na página da turma do aluno.
4. **Seed, e2e e README:** questionário aberto e outro encerrado no seed; e2e: admin cria questionário numa turma do aluno demo, aluno responde e não vê gabarito.
