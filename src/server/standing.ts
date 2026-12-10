export type Rules = { minAverage: number; minRecoveryGrade: number; minAttendancePct: number };
export type StandingInput = {
  rules: Rules;
  assessments: { weight: number; value: number | null }[];
  recovery: number | null;
  attendance: { given: number; absences: number };
};
export type Status = "cursando" | "aprovado" | "recuperacao" | "reprovado_nota" | "reprovado_falta";
export type Standing = {
  average: number | null;
  finalGrade: number | null;
  attendancePct: number | null;
  status: Status;
};

const LABELS: Record<Status, string> = {
  cursando: "Cursando",
  aprovado: "Aprovado",
  recuperacao: "Recuperação",
  reprovado_nota: "Reprovado por nota",
  reprovado_falta: "Reprovado por falta",
};

export const statusLabel = (s: Status): string => LABELS[s];

const cents = (x: number) => Math.round(x * 100);

export function computeStanding({ rules, assessments, recovery, attendance }: StandingInput): Standing {
  const { given } = attendance;
  const absences = Math.min(Math.max(attendance.absences, 0), given);
  const attendancePct = given > 0 ? Math.round(((given - absences) / given) * 1000) / 10 : null;
  // comparação exata (sem arredondar a fração): 74,96% não vira 75%
  const failedAttendance = given > 0 && (given - absences) * 10000 < cents(rules.minAttendancePct) * given;

  // média ponderada em centésimos, half-up
  const graded = assessments.filter((a): a is { weight: number; value: number } => a.value !== null);
  const den = graded.reduce((s, a) => s + cents(a.weight), 0);
  const avg100 =
    den > 0
      ? Math.floor((2 * graded.reduce((s, a) => s + cents(a.value) * cents(a.weight), 0) + den) / (2 * den))
      : null;
  const average = avg100 === null ? null : avg100 / 100;

  const complete = assessments.length > 0 && graded.length === assessments.length;
  let finalGrade: number | null = null;
  let status: Status;

  if (failedAttendance) status = "reprovado_falta";
  else if (!complete || avg100 === null) status = "cursando";
  else if (avg100 >= cents(rules.minAverage)) status = "aprovado";
  else if (recovery === null) status = "recuperacao";
  else {
    const final100 = Math.floor((avg100 + cents(recovery) + 1) / 2);
    finalGrade = final100 / 100;
    status = final100 >= cents(rules.minRecoveryGrade) ? "aprovado" : "reprovado_nota";
  }

  return { average, finalGrade, attendancePct, status };
}
