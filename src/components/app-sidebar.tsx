"use client";

import { BookOpen, FileText, GraduationCap, LayoutDashboard, School, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import type { NavItem } from "@/lib/navigation";

const icons: Record<string, LucideIcon> = { LayoutDashboard, Users, GraduationCap, BookOpen, School, FileText };

export function AppSidebar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <Sidebar>
      <SidebarHeader className="flex-row items-center gap-2 px-4 py-3 text-base font-semibold">
        <GraduationCap aria-hidden className="size-5 text-sidebar-primary" />
        Portal Acadêmico
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => {
                const Icon = icons[item.icon] ?? LayoutDashboard;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={pathname === item.href || pathname.startsWith(`${item.href}/`)}
                      render={<Link href={item.href} />}
                    >
                      <Icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
