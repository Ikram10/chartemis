import Link from "next/link";
import { Logo } from "@/components/glyphs/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { LAB_ROUTES } from "@/lab/routes";
import { TitleFontSwitch } from "./title-font";

export default function LabIndexPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2">
          <TitleFontSwitch />
          <ThemeToggle />
        </div>
      </header>
      <div className="flex flex-col gap-2">
        <h1 className="type-page-title">Design lab</h1>
        <p className="type-body text-muted-foreground">Fixture data only. Nothing here reads the database.</p>
      </div>
      <ul className="flex flex-col gap-3">
        {LAB_ROUTES.map((route) => (
          <li key={route.path}>
            <Link
              href={route.path}
              className="card-surface flex flex-col gap-1 p-5 outline-none transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="type-card-title">{route.title}</span>
              <span className="type-label text-muted-foreground">{route.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
