import { NavLink } from "react-router-dom";
import { LayoutDashboard, Library, Search, Telescope, FolderOpen, BookMarked } from "lucide-react";
import FolderStatus from "./FolderStatus";

const navItems = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/library", icon: Library, label: "Library" },
  { to: "/discover", icon: Telescope, label: "Discover" },
  { to: "/search", icon: Search, label: "Search" },
  { to: "/collections", icon: FolderOpen, label: "Collections" },
];

export default function Sidebar() {
  return (
    <>
      {/* Desktop sidebar */}
      <aside style={{
        width: 220, minHeight: "100vh", background: "var(--bg-base)",
        borderRight: "1px solid var(--border)", display: "flex", flexDirection: "column",
        flexShrink: 0,
      }} className="hidden md:flex">
        {/* Logo */}
        <div style={{ height: 48, display: "flex", alignItems: "center", padding: "0 16px", borderBottom: "1px solid var(--border)" }}>
          <span style={{ color: "var(--accent)", fontWeight: 700, fontSize: 16, letterSpacing: "-0.02em", display: "flex", alignItems: "center", gap: 8 }}>
            <BookMarked size={18} />
            PaperBase
          </span>
        </div>

        {/* Nav */}
        <nav style={{ padding: "12px 8px", flex: 1 }}>
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} end={to === "/"} style={{ textDecoration: "none" }}>
              {({ isActive }) => (
                <div style={{
                  display: "flex", alignItems: "center", gap: 10, padding: "8px 12px",
                  borderRadius: 6, marginBottom: 2, cursor: "pointer", transition: "all 150ms ease",
                  background: isActive ? "var(--bg-elevated)" : "transparent",
                  borderLeft: isActive ? "2px solid var(--accent)" : "2px solid transparent",
                  color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                  fontSize: 14, fontWeight: isActive ? 500 : 400,
                }}>
                  <Icon size={16} />
                  {label}
                </div>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Folder watcher status */}
        <div style={{ padding: "0 0 12px" }}>
          <FolderStatus />
        </div>
      </aside>

      {/* Mobile bottom nav */}
      <nav style={{
        display: "none", position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 100,
        background: "var(--bg-base)", borderTop: "1px solid var(--border)", padding: "8px 0",
      }} className="md:hidden flex">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end={to === "/"} style={{ flex: 1, textDecoration: "none" }}>
            {({ isActive }) => (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, padding: "4px 0", color: isActive ? "var(--accent)" : "var(--text-muted)", fontSize: 10 }}>
                <Icon size={20} />
                {label}
              </div>
            )}
          </NavLink>
        ))}
      </nav>

      <style>{`
        @media (max-width: 768px) {
          .hidden.md\\:flex { display: none !important; }
          .md\\:hidden.flex { display: flex !important; }
        }
        @media (min-width: 769px) {
          .hidden.md\\:flex { display: flex !important; }
          .md\\:hidden.flex { display: none !important; }
        }
      `}</style>
    </>
  );
}
