"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { markNotificationsRead } from "@/app/actions/notifications";
import { relativeDays } from "@/lib/utils";

export type NotificationItem = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
  read: boolean;
};

export function NotificationsMenu({ notifications }: { notifications: NotificationItem[] }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const unread = notifications.filter((item) => !item.read).length;

  function handleMarkRead() {
    startTransition(async () => {
      await markNotificationsRead();
      router.refresh();
    });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Notificações"
        className="relative grid h-9 w-9 place-items-center rounded-lg border border-border-subtle text-content-muted hover:text-content"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-content">
            {unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <button type="button" aria-label="Fechar" className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-border-subtle bg-surface-2 shadow-xl">
            <div className="flex items-center justify-between border-b border-border-subtle px-3 py-2">
              <span className="text-xs font-semibold">Notificações</span>
              <button
                type="button"
                onClick={handleMarkRead}
                disabled={pending || unread === 0}
                className="text-[11px] text-accent disabled:opacity-40"
              >
                Marcar todas como lidas
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-content-muted">Nenhuma notificação por enquanto.</p>
              ) : (
                notifications.map((item) => {
                  const content = (
                    <div className={`border-b border-border-subtle px-3 py-2 ${item.read ? "opacity-60" : ""}`}>
                      <p className="text-xs font-medium">{item.title}</p>
                      {item.body ? <p className="mt-0.5 text-[11px] text-content-muted">{item.body}</p> : null}
                      <p className="mt-1 text-[10px] text-content-muted">{relativeDays(item.createdAt)}</p>
                    </div>
                  );
                  return item.link ? (
                    <Link key={item.id} href={item.link} onClick={() => setOpen(false)} className="block hover:bg-surface-3">
                      {content}
                    </Link>
                  ) : (
                    <div key={item.id}>{content}</div>
                  );
                })
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
