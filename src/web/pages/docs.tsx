/**
 * Docs (spec 1.0.0-web-mode): the embedded documentation, the same text
 * `--skill` prints, with a table of contents on wide screens.
 */
import { useMemo } from "react";
import { Skeleton } from "../components/ui/skeleton";
import { ErrorBanner, Page, useLoad } from "../components/app/page";
import { api } from "../lib/api";
import { headings, Markdown } from "../lib/markdown";

/** Docs page. */
export function DocsPage() {
  const { data, error, reload } = useLoad(api.docs);
  const toc = useMemo(() => (data ? headings(data.markdown).filter((h) => h.level <= 2) : []), [data]);
  return (
    <Page title="Docs" description="The documentation embedded in the binary, the same that agents read with --skill.">
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      {!data ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1fr)_16rem]">
          <article className="min-w-0">
            <Markdown text={data.markdown} />
          </article>
          <nav aria-label="On this page" className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] flex-col gap-1 overflow-y-auto text-meta xl:flex">
            <span className="mb-1 font-semibold text-muted-foreground uppercase">On this page</span>
            {toc.map((h) => (
              <a key={h.id} href={`#${h.id}`} className={`rounded-sm py-0.5 text-muted-foreground hover:text-foreground ${h.level === 2 ? "pl-3" : ""}`}>
                {h.text}
              </a>
            ))}
          </nav>
        </div>
      )}
    </Page>
  );
}
