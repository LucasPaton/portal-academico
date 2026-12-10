import type { Role } from "@/server/session";

export type NavItem = { label: string; href: string; icon: string };

const painel: NavItem = { label: "Painel", href: "/painel", icon: "LayoutDashboard" };
const minhasTurmas: NavItem = { label: "Minhas turmas", href: "/turmas", icon: "School" };

export function navigationFor(role: Role): NavItem[] {
  if (role === "admin") {
    return [
      painel,
      { label: "Usuários", href: "/admin/usuarios", icon: "Users" },
      { label: "Cursos", href: "/admin/cursos", icon: "GraduationCap" },
      { label: "Disciplinas", href: "/admin/disciplinas", icon: "BookOpen" },
      { label: "Turmas", href: "/admin/turmas", icon: "School" },
    ];
  }
  return [painel, minhasTurmas];
}
