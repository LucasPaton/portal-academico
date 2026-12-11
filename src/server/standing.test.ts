import { describe, expect, it } from "vitest";
import { computeStanding, statusLabel, type StandingInput } from "./standing";

const rules = { minAverage: 7, minRecoveryGrade: 5, minAttendancePct: 75 };
const ok = { given: 0, absences: 0 };
const run = (p: Partial<StandingInput>) =>
  computeStanding({ rules, assessments: [], recovery: null, attendance: ok, ...p });

describe("computeStanding", () => {
  it("média ponderada", () => {
    const r = run({ assessments: [{ weight: 2, value: 6 }, { weight: 3, value: 8 }] });
    expect(r.average).toBe(7.2);
    expect(r.status).toBe("aprovado");
  });

  it("limite da média", () => {
    expect(run({ assessments: [{ weight: 1, value: 6.99 }] }).status).toBe("recuperacao");
    expect(run({ assessments: [{ weight: 1, value: 7 }] }).status).toBe("aprovado");
  });

  it("arredonda half-up em centésimos", () => {
    const r = run({ assessments: [{ weight: 1, value: 6.99 }, { weight: 1, value: 7 }] });
    expect(r.average).toBe(7);
    expect(r.status).toBe("aprovado");
  });

  it("pesos decimais são exatos", () => {
    const a = run({ assessments: [{ weight: 0.1, value: 6.99 }, { weight: 0.1, value: 7 }] });
    expect(a.average).toBe(7);
    expect(a.status).toBe("aprovado");
    // (5*35 + 8.1*65)/100 = 7.015 -> half-up 7.02
    expect(run({ assessments: [{ weight: 0.35, value: 5 }, { weight: 0.65, value: 8.1 }] }).average).toBe(7.02);
  });

  it("faltas fora do intervalo são limitadas", () => {
    const a = [{ weight: 1, value: 9 }];
    expect(run({ assessments: a, attendance: { given: 10, absences: -3 } }).attendancePct).toBe(100);
    expect(run({ assessments: a, attendance: { given: 10, absences: 99 } }).attendancePct).toBe(0);
  });

  it("recuperação", () => {
    const a = [{ weight: 1, value: 6 }];
    const pass = run({ assessments: a, recovery: 4 });
    expect(pass.finalGrade).toBe(5);
    expect(pass.status).toBe("aprovado");
    const fail = run({ assessments: a, recovery: 3.9 });
    expect(fail.finalGrade).toBe(4.95);
    expect(fail.status).toBe("reprovado_nota");
  });

  it("ignora recuperação quando média já passa", () => {
    const r = run({ assessments: [{ weight: 1, value: 8 }], recovery: 2 });
    expect(r.finalGrade).toBeNull();
    expect(r.status).toBe("aprovado");
  });

  it("frequência", () => {
    const a = [{ weight: 1, value: 9 }];
    const p = run({ assessments: a, attendance: { given: 20, absences: 5 } });
    expect(p.attendancePct).toBe(75);
    expect(p.status).toBe("aprovado");
    const f = run({ assessments: a, attendance: { given: 20, absences: 6 } });
    expect(f.attendancePct).toBe(70);
    expect(f.status).toBe("reprovado_falta");
  });

  it("limite de frequência", () => {
    const a = [{ weight: 1, value: 9 }];
    expect(run({ assessments: a, attendance: { given: 12, absences: 3 } }).status).toBe("aprovado");
    const f = run({ assessments: a, attendance: { given: 15, absences: 4 } });
    expect(f.attendancePct).toBe(73.3);
    expect(f.status).toBe("reprovado_falta");
  });

  it("não arredonda a frequência para cima na comparação", () => {
    // 74.96% mostra 75 mas reprova
    const r = run({
      rules: { ...rules, minAttendancePct: 75 },
      assessments: [{ weight: 1, value: 9 }],
      attendance: { given: 2500, absences: 626 },
    });
    expect(r.attendancePct).toBe(75);
    expect(r.status).toBe("reprovado_falta");
  });

  it("falta vence mesmo cursando", () => {
    const r = run({ assessments: [{ weight: 1, value: null }], attendance: { given: 4, absences: 4 } });
    expect(r.status).toBe("reprovado_falta");
  });

  it("sem aulas / sem avaliações", () => {
    const r = run({});
    expect(r.attendancePct).toBeNull();
    expect(r.average).toBeNull();
    expect(r.status).toBe("cursando");
  });

  it("avaliação sem nota mantém cursando", () => {
    const r = run({ assessments: [{ weight: 1, value: 9 }, { weight: 1, value: null }] });
    expect(r.average).toBe(9);
    expect(r.status).toBe("cursando");
  });
});

describe("statusLabel", () => {
  it("traduz", () => {
    expect(statusLabel("reprovado_falta")).toBe("Reprovado por falta");
    expect(statusLabel("recuperacao")).toBe("Recuperação");
  });
});
