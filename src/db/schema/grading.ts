import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { classes } from "./academic";
import { users } from "./users";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

export const attendanceStatusEnum = pgEnum("attendance_status", ["presente", "falta", "justificada"]);
export const assessmentKindEnum = pgEnum("assessment_kind", ["regular", "recuperacao"]);

export const lessons = pgTable(
  "lessons",
  {
    id: id(),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    topic: text("topic").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("lessons_class_id_idx").on(t.classId)],
);

export const attendance = pgTable(
  "attendance",
  {
    id: id(),
    lessonId: text("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id),
    status: attendanceStatusEnum("status").notNull(),
  },
  (t) => [unique().on(t.lessonId, t.studentId), index("attendance_student_id_idx").on(t.studentId)],
);

export const assessments = pgTable(
  "assessments",
  {
    id: id(),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: assessmentKindEnum("kind").notNull().default("regular"),
    weight: numeric("weight", { precision: 4, scale: 2 }).notNull().default("1.00"),
    date: date("date", { mode: "string" }),
  },
  (t) => [
    index("assessments_class_id_idx").on(t.classId),
    uniqueIndex("assessments_one_recovery_per_class").on(t.classId).where(sql`kind = 'recuperacao'`),
    check("assessments_weight_positive", sql`${t.weight} > 0 and ${t.weight} <= 10`),
  ],
);

export const grades = pgTable(
  "grades",
  {
    id: id(),
    assessmentId: text("assessment_id")
      .notNull()
      .references(() => assessments.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id),
    value: numeric("value", { precision: 4, scale: 2 }).notNull(),
  },
  (t) => [
    unique().on(t.assessmentId, t.studentId),
    index("grades_student_id_idx").on(t.studentId),
    check("grades_value_range", sql`${t.value} >= 0 and ${t.value} <= 10`),
  ],
);
