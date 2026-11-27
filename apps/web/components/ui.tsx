"use client";
import { ReactNode, useEffect, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  LoaderCircle,
  PackageOpen,
} from "lucide-react";
import { Page, label } from "@/lib/types";
export function Badge({ value }: { value: string }) {
  return (
    <span className={`badge badge-${value.toLowerCase()}`}>{label(value)}</span>
  );
}
export function Heading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="heading-actions">{action}</div>
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={22} /> Loading your workspace…
    </div>
  );
}
export function ErrorBox({
  error,
  retry,
}: {
  error: Error | null;
  retry?: () => void;
}) {
  return (
    <div className="error-box" role="alert">
      {error?.message || "Something went wrong"}
      {retry && (
        <button className="button secondary" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function Empty({
  title = "Nothing here yet",
  description = "Try changing your search or create your first record.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="empty">
      <PackageOpen size={34} />
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
export function FilterBar({
  search,
  onSearch,
  status,
  onStatus,
  statuses,
  children,
}: {
  search: string;
  onSearch: (value: string) => void;
  status?: string;
  onStatus?: (value: string) => void;
  statuses?: string[];
  children?: ReactNode;
}) {
  return (
    <div className="filter-bar">
      <label className="search-field">
        <Search size={17} />
        <input
          aria-label="Search records"
          placeholder="Search records…"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </label>
      <div className="filter-right">
        {statuses && (
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => onStatus?.(e.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        )}
        {children}
      </div>
    </div>
  );
}
export type Column<T> = {
  label: string;
  render: (item: T) => ReactNode;
  className?: string;
};
export function Table<T extends { id: string }>({
  items,
  columns,
  onRow,
}: {
  items: T[];
  columns: Column<T>[];
  onRow?: (item: T) => void;
}) {
  if (!items.length) return <Empty />;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label} className={c.className}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              {columns.map((c, index) => (
                <td key={c.label} className={c.className}>
                  {index === 0 && onRow ? (
                    <button className="row-link" onClick={() => onRow(item)}>
                      {c.render(item)}
                    </button>
                  ) : (
                    c.render(item)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({
  data,
  onPage,
}: {
  data: Pick<Page<unknown>, "total" | "page" | "pages" | "limit">;
  onPage: (page: number) => void;
}) {
  return (
    <div className="pagination">
      <span>
        {data.total
          ? `${(data.page - 1) * data.limit + 1}–${Math.min(data.page * data.limit, data.total)} of ${data.total} records`
          : "0 records"}
      </span>
      <div>
        <button
          className="icon-button"
          aria-label="Previous page"
          disabled={data.page <= 1}
          onClick={() => onPage(data.page - 1)}
        >
          <ChevronLeft size={17} />
        </button>
        <span>
          Page {data.page} of {data.pages}
        </span>
        <button
          className="icon-button"
          aria-label="Next page"
          disabled={data.page >= data.pages}
          onClick={() => onPage(data.page + 1)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "wide" : ""}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="modal-title"
    >
      <div className="modal-header">
        <h2 id="modal-title">{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <div className="modal-content">{children}</div>
    </dialog>
  );
}
export function Field({
  label: fieldLabel,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{fieldLabel}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Submit({
  pending,
  children = "Save changes",
}: {
  pending: boolean;
  children?: ReactNode;
}) {
  return (
    <button type="submit" className="button" disabled={pending}>
      {pending ? (
        <>
          <LoaderCircle size={16} className="spin" />
          Saving…
        </>
      ) : (
        children
      )}
    </button>
  );
}
export function Stat({
  label: statLabel,
  value,
  icon,
  detail,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{statLabel}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <div className="stat-detail">{detail}</div>
    </div>
  );
}
