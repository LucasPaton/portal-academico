export const brDate = (iso: string) => iso.split("-").reverse().join("/");
export const brNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
