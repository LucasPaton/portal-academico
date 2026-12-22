# Modelo de dados (PostgreSQL)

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

[Voltar ao README](../README.md)
