/**
 * Data table of the web interface with sortable columns. Headers are
 * buttons with `aria-sort`; below 640 px the same rows render as a list of
 * label and value pairs, so nothing scrolls sideways on a phone.
 */
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "../../lib/utils";

/** Column of the data table. */
export interface Column<Row> {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** Value used to sort; the column is sortable when present. */
  sortValue?: (row: Row) => string | number;
  align?: "left" | "right";
  /** Hidden from the phone list (secondary data). */
  hideOnMobile?: boolean;
}

/** Sort state. */
export interface SortState {
  key: string;
  dir: "asc" | "desc";
}

/** Props of the data table. */
export interface DataTableProps<Row> {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  /** Column that titles each item in the phone list. */
  primaryKey?: string;
  initialSort?: SortState;
  caption?: string;
  className?: string;
}

/** Sorts rows by a column, stable, numbers before strings. */
export function sortRows<Row>(rows: Row[], columns: Column<Row>[], sort: SortState | null): Row[] {
  if (!sort) return rows;
  const col = columns.find((c) => c.key === sort.key);
  if (!col?.sortValue) return rows;
  const get = col.sortValue;
  const factor = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = get(a);
    const vb = get(b);
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * factor;
    return String(va).localeCompare(String(vb), "pt-BR") * factor;
  });
}

/** Table with sortable headers and a phone list fallback. */
export function DataTable<Row>({ columns, rows, rowKey, primaryKey, initialSort, caption, className }: DataTableProps<Row>) {
  const [sort, setSort] = useState<SortState | null>(initialSort ?? null);
  const sorted = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort]);
  const toggle = (key: string) =>
    setSort((s) => (s?.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  const primary = columns.find((c) => c.key === primaryKey) ?? columns[0]!;

  return (
    <div className={cn("overflow-hidden rounded-lg border border-border bg-card", className)}>
      <table className="hidden w-full border-collapse text-body sm:table">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="bg-muted/60">
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              const ariaSort = active ? (sort!.dir === "asc" ? "ascending" : "descending") : c.sortValue ? "none" : undefined;
              return (
                <th key={c.key} scope="col" aria-sort={ariaSort} className={cn("h-10 whitespace-nowrap border-b border-border px-3 text-label font-medium text-muted-foreground", c.align === "right" ? "text-right" : "text-left")}>
                  {c.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggle(c.key)}
                      className={cn("-mx-1.5 inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-sm px-1.5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring", active && "text-foreground")}
                    >
                      {c.header}
                      {active ? sort!.dir === "asc" ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden /> : <ArrowUpDown className="size-3.5 opacity-60" aria-hidden />}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={rowKey(row)} className="border-b border-border transition-colors last:border-b-0 hover:bg-muted/50">
              {columns.map((c) => (
                <td key={c.key} className={cn("h-11 px-3 align-middle", c.align === "right" && "text-right tabular")}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="divide-y divide-border sm:hidden" aria-label={caption}>
        {sorted.map((row) => (
          <li key={rowKey(row)} className="flex flex-col gap-1.5 px-4 py-3">
            <div className="font-medium">{primary.cell(row)}</div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-meta">
              {columns
                .filter((c) => c !== primary && !c.hideOnMobile)
                .map((c) => (
                  <div key={c.key} className="contents">
                    <dt className="text-muted-foreground">{c.header}</dt>
                    <dd className="min-w-0 truncate">{c.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
