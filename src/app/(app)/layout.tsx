import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { MobileNav, Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return (
    <div className="flex min-h-screen bg-surface">
      <Sidebar user={user} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          notifications={notifications.map((item) => ({
            id: item.id,
            title: item.title,
            body: item.body,
            link: item.link,
            createdAt: item.createdAt.toISOString(),
            read: Boolean(item.readAt),
          }))}
        />
        <main className="flex-1 px-4 pb-20 pt-6 md:px-8 md:pb-10">{children}</main>
        <MobileNav />
      </div>
    </div>
  );
}
