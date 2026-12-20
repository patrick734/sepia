import { Footer } from "./footer";

export type TocItem = { id: string; label: string };

/** Layout for long-form pages: title, lead, an on-this-page list on wide screens, then the text. */
export function DocShell({ title, lead, updated, toc, children }: { title: string; lead?: React.ReactNode; updated?: string; toc: TocItem[]; children: React.ReactNode }) {
  return (
    <div className="pt-2">
      <header className="max-w-2xl">
        <h1 className="text-[28px] leading-tight font-bold sm:text-[36px]">{title}</h1>
        {lead && <p className="mt-3 text-[15px] leading-relaxed text-muted">{lead}</p>}
        {updated && <p className="mt-3 text-[12px] text-muted">Last updated {updated}</p>}
      </header>
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_200px]">
        <article className="doc max-w-2xl">{children}</article>
        <nav className="hidden lg:block">
          <div className="sticky top-8">
            <div className="mb-3 text-[12px] font-semibold">On this page</div>
            <ul className="space-y-2 text-[12px] text-muted">
              {toc.map((t) => (
                <li key={t.id}>
                  <a href={`#${t.id}`} className="hover:text-text">
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
      <Footer />
    </div>
  );
}
