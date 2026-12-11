import { Input } from "@/components/ui/input";

/** Busca no servidor via ?q= (formulário GET, funciona sem JS). */
export function SearchBox({ q, placeholder }: { q?: string; placeholder: string }) {
  return (
    <form role="search" className="max-w-sm flex-1">
      <Input name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} />
    </form>
  );
}
