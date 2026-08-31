import Link from "next/link";
import { Compass } from "lucide-react";
import { CommandPalette } from "@/components/shell/command-palette";
import { NotificationsMenu, type NotificationItem } from "@/components/shell/notifications-menu";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export function Topbar({ notifications }: { notifications: NotificationItem[] }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border-subtle bg-surface/80 px-4 backdrop-blur">
      <Link href="/dashboard" className="flex items-center gap-2 text-sm font-semibold md:hidden">
        <Compass className="h-5 w-5 text-accent" />
        JobPilot
      </Link>
      <div className="hidden flex-1 md:block">
        <CommandPalette />
      </div>
      <div className="flex items-center gap-2">
        <div className="md:hidden">
          <CommandPalette />
        </div>
        <NotificationsMenu notifications={notifications} />
        <ThemeToggle />
      </div>
    </header>
  );
}
