// Main navigation (spec section 5). `key` is the single-letter shortcut used after pressing "g".
export const NAV = [
  { href: "/", label: "Command Center", key: "h", exact: true },
  { href: "/pipeline", label: "Pipeline", key: "p" },
  { href: "/clients", label: "Clients", key: "c" },
  { href: "/sites", label: "Sites", key: "s" },
  { href: "/revenue", label: "Revenue", key: "r" },
  { href: "/goals", label: "Goals", key: "g" },
  { href: "/approvals", label: "Approvals", key: "a" },
  { href: "/settings", label: "Settings", key: "," },
] as const;

export type NavItem = (typeof NAV)[number];

export function isActive(pathname: string, item: { href: string; exact?: boolean }) {
  if ("exact" in item && item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
