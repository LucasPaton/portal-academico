export const brDate = (iso: string) => iso.split("-").reverse().join("/");
export const brNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
export const brPct = (n: number) => `${n.toFixed(1).replace(".", ",")}%`;
export const brNum = (n: number | null) => (n === null ? "—" : brNumber.format(n));
/** Data e hora no fuso de Brasília (prazos). */
export const brDateTime = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
