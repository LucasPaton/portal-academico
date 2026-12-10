"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/server/action";

export function ActionButton({ action, children }: { action: () => Promise<ActionResult>; children: React.ReactNode }) {
  const [pending, start] = useTransition();
  return (
    <Button variant="ghost" size="sm" disabled={pending}
      onClick={() => start(async () => { const r = await action(); if (!r.ok) toast.error(r.error); })}>
      {children}
    </Button>
  );
}

