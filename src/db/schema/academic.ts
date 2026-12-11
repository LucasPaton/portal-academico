import { index, integer, numeric, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { users } from "./users";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

export const courses = pgTable("courses", {
  id: id(),
  name: text("name").notNull().unique(),
  minAverage: numeric("min_average", { precision: 4, scale: 2 }).notNull().default("7.00"),
  minRecoveryGrade: numeric("min_recovery_grade", { precision: 4, scale: 2 })
    .notNull()
    .default("5.00"),
  minAttendancePct: integer("min_attendance_pct").notNull().default(75),
});

export const subjects = pgTable(
  "subjects",
  {
    id: id(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id),
    name: text("name").notNull(),
    workloadHours: integer("workload_hours").notNull(),
  },
  (t) => [unique().on(t.courseId, t.name)],
);

export const classes = pgTable(
  "classes",
  {
    id: id(),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id),
    professorId: text("professor_id")
      .notNull()
      .references(() => users.id),
    term: text("term").notNull(),
    name: text("name").notNull(),
  },
  (t) => [unique().on(t.subjectId, t.term, t.name), index("classes_professor_id_idx").on(t.professorId)],
);

export const enrollments = pgTable(
  "enrollments",
  {
    id: id(),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id),
    enrolledAt: timestamp("enrolled_at").notNull().defaultNow(),
  },
  (t) => [unique().on(t.classId, t.studentId), index("enrollments_student_id_idx").on(t.studentId)],
);
