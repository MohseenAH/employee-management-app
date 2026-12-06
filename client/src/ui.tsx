import { Badge as StatusBadge } from "./components/ui/badge";
import { useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Slot } from "@radix-ui/react-slot";
import { X, Layers3, ArrowUpDown, Inbox } from "lucide-react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { describe } from "./lib/api";
export function Brand() {
  return (
    <span className="brand">
      <span className="brandIcon">
        <Layers3 size={21} />
      </span>
      EmployeeHub
    </span>
  );
}
export function Button({
  asChild = false,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { asChild?: boolean }) {
  const C = asChild ? Slot : "button";
  return <C {...props} className={"button " + (props.className || "")} />;
}
export function Modal({
  title,
  open,
  close,
  children,
}: {
  title: string;
  open: boolean;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal" aria-describedby={undefined}>
          <div className="row between">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon" aria-label="Close">
              <X size={18} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function ErrorBox({ error }: { error: unknown }) {
  return error ? (
    <p role="alert" className="error">
      {describe(error)}
    </p>
  ) : null;
}
export function Load<T>({
  query,
  children,
}: {
  query: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    data: T | undefined;
    refetch: () => unknown;
  };
  children: (data: T) => ReactNode;
}) {
  if (query.isPending)
    return (
      <div role="status" className="state">
        Loading records…
      </div>
    );
  if (query.isError || query.data === undefined)
    return (
      <div className="state">
        <ErrorBox error={query.error} />
        <Button onClick={() => query.refetch()}>Retry</Button>
      </div>
    );
  return children(query.data);
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="state">
      <Inbox size={20} />
      {children}
    </div>
  );
}
export function Badge({ value }: { value: string }) {
  return (
    <StatusBadge
      className={"badge " + value.toLowerCase().replaceAll(" ", "-")}
    >
      {value}
    </StatusBadge>
  );
}
export function Heading({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <header className="pageHead">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </header>
  );
}
export function Table<T>({
  rows,
  columns,
  sort = false,
}: {
  rows: T[];
  columns: ColumnDef<T>[];
  sort?: boolean;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    enableSorting: sort,
  });
  if (!rows.length) return <Empty>No matching records</Empty>;
  return (
    <div className="tableWrap">
      <table>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((h) => (
                <th key={h.id}>
                  {h.column.getCanSort() ? (
                    <button
                      className="plain"
                      onClick={h.column.getToggleSortingHandler()}
                    >
                      {flexRender(h.column.columnDef.header, h.getContext())}{" "}
                      <ArrowUpDown size={12} />
                    </button>
                  ) : (
                    flexRender(h.column.columnDef.header, h.getContext())
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((r) => (
            <tr key={r.id}>
              {r.getVisibleCells().map((c) => (
                <td key={c.id}>
                  {flexRender(c.column.columnDef.cell, c.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Avatar({ name }: { name: string }) {
  return (
    <span className={"avatar a" + (name.charCodeAt(0) % 4)}>
      {name
        .split(" ")
        .map((s) => s[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
export function DateText({ date }: { date: string }) {
  return (
    <>
      {new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(date.slice(0, 10) + "T00:00:00Z"))}
    </>
  );
}
