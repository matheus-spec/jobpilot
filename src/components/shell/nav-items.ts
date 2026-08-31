import {
  Briefcase,
  ClipboardList,
  Compass,
  FileText,
  LayoutDashboard,
  LineChart,
  MessagesSquare,
  Settings,
  Target,
  TrendingUp,
  User,
} from "lucide-react";

export const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/jobs", label: "Radar de Vagas", icon: Compass },
  { href: "/applications", label: "Candidaturas", icon: Briefcase },
  { href: "/interviews", label: "Entrevistas", icon: MessagesSquare },
  { href: "/resumes", label: "Currículos", icon: FileText },
  { href: "/profile", label: "Meu Perfil", icon: User },
  { href: "/development", label: "Meu Desenvolvimento", icon: TrendingUp },
  { href: "/insights", label: "Insights", icon: LineChart },
  { href: "/goals", label: "Metas", icon: Target },
  { href: "/advisor", label: "Career Advisor", icon: ClipboardList },
  { href: "/settings", label: "Configurações", icon: Settings },
] as const;

export type NavItem = (typeof navItems)[number];
