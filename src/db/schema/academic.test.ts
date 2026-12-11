import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, courses, enrollments, subjects, users } from "@/db/schema";
import { resetDb } from "@/db/test-utils";

async function seedTurma() {
  const [prof] = await db
    .insert(users)
    .values({ id: "u-prof", name: "Prof", email: "prof@x.com", role: "professor" })
    .returning();
  const [aluno] = await db
    .insert(users)
    .values({ id: "u-aluno", name: "Aluno", email: "aluno@x.com", role: "aluno" })
    .returning();
  const [course] = await db.insert(courses).values({ name: "Direito" }).returning();
  const [subject] = await db
    .insert(subjects)
    .values({ courseId: course.id, name: "Civil", workloadHours: 60 })
    .returning();
  const [turma] = await db
    .insert(classes)
    .values({ subjectId: subject.id, professorId: prof.id, term: "2027.1", name: "A" })
    .returning();
  return { aluno, course, turma };
}

describe("esquema acadêmico", () => {
  beforeEach(resetDb);

  it("curso novo vem com média 7, recuperação 5 e frequência 75", async () => {
    const [c] = await db.insert(courses).values({ name: "Medicina" }).returning();
    expect(c.minAverage).toBe("7.00");
    expect(c.minRecoveryGrade).toBe("5.00");
    expect(c.minAttendancePct).toBe(75);
  });

  it("não permite matricular o mesmo aluno duas vezes na turma", async () => {
    const { aluno, turma } = await seedTurma();
    await db.insert(enrollments).values({ classId: turma.id, studentId: aluno.id });
    await expect(
      db.insert(enrollments).values({ classId: turma.id, studentId: aluno.id }),
    ).rejects.toThrow();
  });

  it("apagar turma apaga as matrículas", async () => {
    const { aluno, turma } = await seedTurma();
    await db.insert(enrollments).values({ classId: turma.id, studentId: aluno.id });
    await db.delete(classes).where(eq(classes.id, turma.id));
    const rows = await db.select().from(enrollments).where(eq(enrollments.classId, turma.id));
    expect(rows).toHaveLength(0);
  });
});
