/**
 * Small Markdown renderer for the embedded documentation (spec
 * 1.0.0-web-mode). It builds React elements, never raw HTML, so text from
 * the docs cannot inject markup. Covers headings, paragraphs, lists, fenced
 * code, tables, block quotes, inline code, bold, italics and links.
 */
import type { ReactNode } from "react";

/** Slug used as a heading anchor. */
export function slug(text: string): string {
  return text.toLowerCase().replace(/[`*_]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(pattern)) {
    const token = match[0];
    if (match.index! > last) out.push(text.slice(last, match.index));
    const k = `${key}-${i++}`;
    if (token.startsWith("`")) out.push(<code key={k} className="rounded-sm bg-muted px-1 py-0.5 font-mono text-code">{token.slice(1, -1)}</code>);
    else if (token.startsWith("**")) out.push(<strong key={k}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith("*")) out.push(<em key={k}>{token.slice(1, -1)}</em>);
    else {
      const [, label, href] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)!;
      const safe = /^(https?:|#|\/)/.test(href!) ? href : undefined;
      out.push(<a key={k} href={safe} className="text-accent-foreground underline underline-offset-4" target={safe?.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{label}</a>);
    }
    last = match.index! + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Headings found in the text, for the table of contents. */
export function headings(markdown: string): Array<{ level: number; text: string; id: string }> {
  const out: Array<{ level: number; text: string; id: string }> = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (line.startsWith("```")) fenced = !fenced;
    const match = !fenced && /^(#{1,3})\s+(.+)$/.exec(line);
    if (match) out.push({ level: match[1]!.length, text: match[2]!.replace(/`/g, ""), id: slug(match[2]!) });
  }
  return out;
}

/** Renders Markdown as React elements. */
export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/<!--[\s\S]*?-->/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let n = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const key = `b${n++}`;
    if (line.startsWith("```")) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.startsWith("```")) body.push(lines[i++]!);
      i++;
      blocks.push(<pre key={key} className="overflow-x-auto rounded-md border border-border bg-muted/60 p-3 font-mono text-code">{body.join("\n")}</pre>);
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1]!.length;
      const cls = level === 1 ? "text-title font-semibold mt-4" : level === 2 ? "text-section font-semibold mt-6 border-t border-border pt-5" : "text-body font-semibold mt-3";
      const Tag = (`h${Math.min(level + 1, 6)}`) as "h2";
      blocks.push(<Tag key={key} id={slug(heading[2]!)} className={`scroll-mt-20 ${cls}`}>{inline(heading[2]!, key)}</Tag>);
      i++;
      continue;
    }
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1]!)) {
      const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && /^\s*\|/.test(lines[i]!)) rows.push(cells(lines[i++]!));
      blocks.push(
        <div key={key} className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-meta">
            <thead className="bg-muted/60"><tr>{head.map((h, j) => <th key={j} className="px-3 py-2 font-semibold">{inline(h, `${key}h${j}`)}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">{rows.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j} className="px-3 py-2 align-top">{inline(c, `${key}r${ri}c${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i]!)) {
        let item = lines[i++]!.replace(/^\s*([-*]|\d+\.)\s+/, "");
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]!) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i]!)) item += ` ${lines[i++]!.trim()}`;
        items.push(item);
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(<List key={key} className={`flex flex-col gap-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>{items.map((it, j) => <li key={j}>{inline(it, `${key}i${j}`)}</li>)}</List>);
      continue;
    }
    if (line.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && lines[i]!.startsWith(">")) quote.push(lines[i++]!.replace(/^>\s?/, ""));
      blocks.push(<blockquote key={key} className="border-l-2 border-primary/50 pl-3 text-muted-foreground">{inline(quote.join(" "), key)}</blockquote>);
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,6}\s|```|>|\s*([-*]|\d+\.)\s+|\s*\|)/.test(lines[i]!)) para.push(lines[i++]!.trim());
    blocks.push(<p key={key} className="text-pretty">{inline(para.join(" "), key)}</p>);
  }
  return <div className="flex max-w-3xl flex-col gap-3 text-body leading-relaxed">{blocks}</div>;
}
