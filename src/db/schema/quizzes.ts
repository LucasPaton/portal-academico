import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { classes } from "./academic";
import { assessments } from "./grading";
import { users } from "./users";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

export const quizzes = pgTable(
  "quizzes",
  {
    id: id(),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    // Avaliação criada ao lançar as notas no boletim (opcional).
    assessmentId: text("assessment_id").references(() => assessments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("quizzes_class_id_idx").on(t.classId)],
);

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: id(),
    quizId: text("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    prompt: text("prompt").notNull(),
    options: text("options").array().notNull(),
    correctIndex: integer("correct_index").notNull(),
  },
  (t) => [
    unique().on(t.quizId, t.position),
    check("quiz_questions_correct_in_range", sql`${t.correctIndex} >= 0 and ${t.correctIndex} < cardinality(${t.options})`),
  ],
);

export const quizSubmissions = pgTable(
  "quiz_submissions",
  {
    id: id(),
    quizId: text("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id),
    // Alternativa escolhida por questão, na ordem de `position`.
    answers: integer("answers").array().notNull(),
    score: integer("score").notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.quizId, t.studentId), index("quiz_submissions_student_id_idx").on(t.studentId)],
);
