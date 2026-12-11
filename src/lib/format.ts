export const brDate = (iso: string) => iso.split("-").reverse().join("/");
export const brNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
export const brPct = (n: number) => `${n.toFixed(1).replace(".", ",")}%`;
export const brNum = (n: number | null) => (n === null ? "—" : brNumber.format(n));
