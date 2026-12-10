import { FormDialog } from "@/components/form-dialog";
import { SearchBox } from "@/components/search-box";
import { SelectField } from "@/components/select-field";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdminPage } from "@/server/action";
import { listUsers } from "@/server/users";
import { createUserAction, updateUserAction } from "./actions";

const roles = [
  { value: "admin", label: "Administrador" },
  { value: "professor", label: "Professor" },
  { value: "aluno", label: "Aluno" },
];

export default async function UsuariosPage(props: PageProps<"/admin/usuarios">) {
  const actor = await requireAdminPage();
  const { q } = await props.searchParams;
  const search = typeof q === "string" ? q : undefined;
  const users = await listUsers(actor, { q: search });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Usuários</h1>
      <div className="flex items-center justify-between gap-2">
        <SearchBox q={search} placeholder="Buscar por nome ou e-mail" />
        <FormDialog title="Novo usuário" trigger="Novo usuário" action={createUserAction} submitLabel="Criar">
          <div className="grid gap-1.5"><Label htmlFor="n">Nome</Label><Input id="n" name="name" required /></div>
          <div className="grid gap-1.5"><Label htmlFor="e">E-mail</Label><Input id="e" name="email" type="email" required /></div>
          <SelectField name="role" label="Papel" options={roles} />
        </FormDialog>
      </div>
      <Table>
        <TableHeader>
          <TableRow><TableHead>Nome</TableHead><TableHead>E-mail</TableHead><TableHead>Papel</TableHead><TableHead className="w-24"><span className="sr-only">Ações</span></TableHead></TableRow>
        </TableHeader>
        <TableBody>
          {users.map((u) => (
            <TableRow key={u.id}>
              <TableCell>{u.name}</TableCell>
              <TableCell>{u.email}</TableCell>
              <TableCell><Badge variant="secondary">{roles.find((r) => r.value === u.role)?.label}</Badge></TableCell>
              <TableCell>
                <FormDialog title="Editar usuário" trigger="Editar" variant="ghost" action={updateUserAction}>
                  <input type="hidden" name="id" value={u.id} />
                  <div className="grid gap-1.5"><Label htmlFor={`n-${u.id}`}>Nome</Label><Input id={`n-${u.id}`} name="name" defaultValue={u.name} required /></div>
                  <SelectField name="role" label="Papel" options={roles} defaultValue={u.role} />
                </FormDialog>
              </TableCell>
            </TableRow>
          ))}
          {!users.length && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Nenhum usuário encontrado</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}
