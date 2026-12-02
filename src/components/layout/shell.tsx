"use client";
import { ErrorText } from "@/components/error-text";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Route,
  Layers,
  GraduationCap,
  Trophy,
  Medal,
  UserRound,
  Settings,
  MoreHorizontal,
  Landmark,
  Sparkles,
  ShieldCheck,
  BookOpen,
} from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/provider";
import { Modal } from "@/components/ui";
const links = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/learn", label: "Обучение", icon: Route },
  { href: "/practice", label: "Тренировка", icon: Layers },
  { href: "/exam", label: "Экзамен", icon: GraduationCap },
  { href: "/leaderboard", label: "Рейтинг", icon: Trophy },
  { href: "/achievements", label: "Достижения", icon: Medal },
  { href: "/profile", label: "Мой профиль", icon: UserRound },
  { href: "/about", label: "О проекте и правила", icon: BookOpen },
];
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { content, profile, admin } = useApp();
  const [more, setMore] = useState(false);
  const active = (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href);
  return (
    <div
      className="app-shell"
      style={
        { "--color-primary": content.settings.primary } as React.CSSProperties
      }
    >
      <a className="skip" href="#main">
        К содержимому
      </a>
      <aside className="sidebar">
        <Link href="/" className="brand">
          <div className="brand-icon">
            {content.settings.logo_url ? (
              <img src={content.settings.logo_url} alt="Логотип" />
            ) : (
              <Landmark size={29} />
            )}
          </div>
          <span>
            Университет
            <br />
            <strong>в лицах</strong>
          </span>
        </Link>
        <div className="university">МГТУ им. Н. Э. Баумана</div>
        <div className="nav-caption">МОЙ УНИВЕРСИТЕТ</div>
        <nav>
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`nav-link ${active(href) ? "active" : ""}`}
            >
              <Icon size={21} />
              {label}
              {href === "/learn" && <span className="nav-tag">Старт</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <Sparkles size={20} />
            <strong>Знания объединяют</strong>
            <p>
              Узнавай своих.
              <br />
              Чувствуй себя своим.
            </p>
          </div>
          {admin && (
            <Link className="nav-link" href="/admin">
              <Settings size={19} />
              Управление
            </Link>
          )}
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            Мой университет <span>/</span>{" "}
            <strong>
              {path.startsWith("/admin")
                ? "Управление"
                : links.find((x) => active(x.href))?.label ||
                  "Университет в лицах"}
            </strong>
          </div>
          <div className="top-actions">
            <span className="xp">
              <Sparkles size={17} />
              {profile ? `${profile.xp} XP` : "Учись без ограничений"}
            </span>
            <Link href={profile ? "/profile" : "/login"} className="account">
              <span className="avatar small">
                {profile?.nickname.slice(0, 1) || <UserRound size={18} />}
              </span>
              <span>{profile?.nickname || "Войти"}</span>
            </Link>
          </div>
        </header>
        <main id="main">
          {content.error && (
            <div role="alert" className="notice error">
              <ErrorText message={content.error} />
            </div>
          )}
          {children}
        </main>
        <footer>
          <span>Университет в лицах · Учимся узнавать друг друга</span>
          <Link href="/privacy">Конфиденциальность</Link>
        </footer>
      </div>
      <nav className="mobile-nav">
        {links.slice(1, 5).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={active(href) ? "active" : ""}>
            <Icon size={22} />
            <span>{label}</span>
          </Link>
        ))}
        <button onClick={() => setMore(true)}>
          <MoreHorizontal />
          <span>Ещё</span>
        </button>
      </nav>
      <Modal open={more} onOpenChange={setMore} title="Ещё в приложении">
        <div className="stack">
          {[links[0], links[5], links[6], links[7]].map(
            ({ href, label, icon: Icon }) => (
              <Link
                onClick={() => setMore(false)}
                className="nav-link"
                key={href}
                href={href}
              >
                <Icon />
                {label}
              </Link>
            ),
          )}
          {admin && (
            <Link
              href="/admin"
              onClick={() => setMore(false)}
              className="nav-link"
            >
              <ShieldCheck />
              Управление
            </Link>
          )}
        </div>
      </Modal>
    </div>
  );
}
