"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  isActive: (pathname: string) => boolean;
}

const ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true as const,
};

const items: NavItem[] = [
  {
    href: "/",
    label: "Visão geral",
    isActive: (pathname) => pathname === "/" || pathname.startsWith("/medidor"),
    icon: (
      <svg {...ICON_PROPS}>
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    ),
  },
  {
    href: "/graficos",
    label: "Gráficos",
    isActive: (pathname) => pathname === "/graficos" || pathname.startsWith("/graficos/"),
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M3 3v18h18" />
        <path d="m7 15 4-5 3 3 5-7" />
      </svg>
    ),
  },
  {
    href: "/metas",
    label: "Metas",
    isActive: (pathname) => pathname === "/metas" || pathname.startsWith("/metas/"),
    icon: (
      <svg {...ICON_PROPS}>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1" />
      </svg>
    ),
  },
  {
    href: "/mapa",
    label: "Mapa",
    isActive: (pathname) => pathname === "/mapa" || pathname.startsWith("/mapa/"),
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11Z" />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
    ),
  },
  {
    href: "/municipios",
    label: "Municípios",
    isActive: (pathname) => pathname === "/municipios" || pathname.startsWith("/municipios/"),
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M4 21V8.5L12 4l8 4.5V21" />
        <path d="M9 21v-5h6v5" />
        <path d="M9 10.5h.01" />
        <path d="M15 10.5h.01" />
        <path d="M9 13.5h.01" />
        <path d="M15 13.5h.01" />
      </svg>
    ),
  },
  {
    href: "/pressao",
    label: "Pressão",
    isActive: (pathname) => pathname === "/pressao" || pathname.startsWith("/pressao/"),
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
        <path d="M12 14 16 9" />
        <path d="M4.5 17.5a9 9 0 1 1 15 0" />
        <path d="M7 21h10" />
      </svg>
    ),
  },
];

export function NavLinks() {
  const pathname = usePathname() ?? "/";

  return (
    <nav
      aria-label="Navegação principal"
      className="flex max-w-full flex-wrap items-center gap-1 sm:gap-1.5"
    >
      {items.map((item) => {
        const active = item.isActive(pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={[
              "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300",
              active
                ? "bg-white/15 text-white shadow-sm ring-1 ring-white/15"
                : "text-cyan-100/80 hover:bg-white/10 hover:text-white",
            ].join(" ")}
          >
            {item.icon}
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
