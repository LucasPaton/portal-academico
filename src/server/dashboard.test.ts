import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "@/db/test-utils";
import { enroll, makeClass, makeCourse, makeSubject, makeUser } from "@/db/test-factories";
import { dashboardIndicators } from "@/server/dashboard";

beforeEach(resetDb);

const values = async (u: Parameters<typeof dashboardIndicators>[0]) => (await dashboardIndicators(u)).map((i) => i.value);

describe("dashboardIndicators", () => {
  it("conta por papel", async () => {
    const admin = await makeUser("admin");
    const prof = await makeUser("professor");
    const a1 = await makeUser("aluno");
    const a2 = await makeUser("aluno");
    await makeUser("aluno", { archivedAt: new Date() });
    const s1 = await makeSubject((await makeCourse()).id);
    const s2 = await makeSubject((await makeCourse()).id);
    const c1 = await makeClass({ subjectId: s1.id, professorId: prof.id });
    const c2 = await makeClass({ subjectId: s2.id, professorId: prof.id });
    await makeClass({ subjectId: s1.id, professorId: (await makeUser("professor")).id });
    await enroll(c1.id, a1.id);
    await enroll(c2.id, a1.id);
    await enroll(c2.id, a2.id);

    expect(await values(admin)).toEqual(["2", "3", "2"]);
    expect(await values(prof)).toEqual(["2", "2", "2"]);
    expect(await values(a1)).toEqual(["2", "2", "—"]);
    expect(await values(a2)).toEqual(["1", "1", "—"]);
  });
});
