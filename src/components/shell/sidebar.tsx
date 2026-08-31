"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, LogOut } from "lucide-react";
import { navItems } from "@/components/shell/nav-items";
import { logoutAction } from "@/app/actions/auth";
import { cn, initials } from "@/lib/utils";

export function Sidebar({ user }: { user: { name: string; email: string; photoUrl: string | null } }) {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col justify-between border-r border-border-subtle bg-surface-2 px-3 py-4 md:flex lg:w-64">
      <div className="flex flex-1 flex-col gap-6 overflow-y-auto">
        <Link href="/dashboard" className="flex items-center gap-2 px-2 text-sm font-semibold">
          <Compass className="h-5 w-5 text-accent" />
          JobPilot
        </Link>
        <nav className="flex flex-col gap-0.5">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                  active ? "bg-surface-3 font-medium text-content" : "text-content-muted hover:bg-surface-3/60 hover:text-content",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-border-subtle p-2">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
          {initials(user.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium">{user.name}</p>
          <p className="truncate text-[11px] text-content-muted">{user.email}</p>
        </div>
        <form action={logoutAction}>
          <button type="submit" aria-label="Sair" className="rounded-md p-1.5 text-content-muted hover:bg-surface-3 hover:text-content">
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const items = navItems.slice(0, 5);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border-subtle bg-surface-2 md:hidden">
      {items.map((item) => {
        const active = pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-1 flex-col items-center gap-1 py-2 text-[10px]",
              active ? "text-accent" : "text-content-muted",
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label.split(" ")[0]}
          </Link>
        );
      })}
    </nav>
  );
}
