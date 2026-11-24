import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ArrowRight, CircleAlert, CircleCheck, Search, X } from "lucide-react";
import {
  classificationLabel,
  type SimilarityClassification,
} from "./similarity";
import type { Status } from "./types";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="logo" aria-label="ResearchNAV">
      <span className="logo-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      {!compact && (
        <span className="logo-type">
          Research<span>NAV</span>
        </span>
      )}
    </span>
  );
}

export function AnimatedStat({
  value,
  placeholder,
  variant = "count",
}: {
  value: number | null;
  placeholder?: ReactNode;
  variant?: "count" | "year";
}) {
  const target = value ?? 0;
  const [display, setDisplay] = useState<number | ReactNode>(
    value ?? placeholder ?? 0,
  );
  const elementRef = useRef<HTMLElement>(null);
  const previousTarget = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    if (!("IntersectionObserver" in window)) {
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setVisible(true);
        observer.disconnect();
      },
      { threshold: 0.35 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || value === null || target === previousTarget.current) return;
    previousTarget.current = target;
    if (
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
    ) {
      const frame = requestAnimationFrame(() => setDisplay(target));
      return () => cancelAnimationFrame(frame);
    }

    const duration = 900;
    const startedAt = performance.now();
    let frame = 0;
    const animate = (now: number) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      if (variant === "year" && progress < 0.82) {
        const cycle = Math.floor(progress * 24);
        setDisplay(target + ((cycle * 7) % 15));
      } else {
        setDisplay(
          variant === "year"
            ? target
            : Math.round(target * (1 - Math.pow(1 - progress, 3))),
        );
      }
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(() => {
      setDisplay(variant === "year" ? target + 9 : 0);
      frame = requestAnimationFrame(animate);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, value, variant, visible]);

  return <strong ref={elementRef}>{display}</strong>;
}

export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet" | "rust";
}) {
  return (
    <button className={`button button-${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function ToastNotification({
  message,
  type = "success",
  duration = 3000,
  onDismiss,
}: {
  message: string;
  type?: "success" | "error";
  duration?: number;
  onDismiss: () => void;
}) {
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (duration <= 0) return;
    const timeoutId = window.setTimeout(() => dismissRef.current(), duration);
    return () => window.clearTimeout(timeoutId);
  }, [duration, message]);

  return (
    <div
      className={`toast toast-notification${type === "error" ? " is-error" : ""}`}
      role={type === "error" ? "alert" : "status"}
      aria-live={type === "error" ? "assertive" : "polite"}
    >
      <span className="toast-status-icon" aria-hidden="true">
        {type === "error" ? <CircleAlert /> : <CircleCheck />}
      </span>
      <p>{message}</p>
      <button
        type="button"
        className="toast-dismiss"
        aria-label="Dismiss notification"
        onClick={onDismiss}
      >
        <X />
      </button>
    </div>
  );
}

export function StatusChip({ status }: { status: Status }) {
  return (
    <span
      className={`status-chip status-${status.toLowerCase().replaceAll(" ", "-")}`}
    >
      {status}
    </span>
  );
}

export type SortDirection = "asc" | "desc";

/** A table header that keeps sorting controls inside the existing header styling. */
export function SortableHeader({
  sortKey,
  activeSort,
  direction = "asc",
  onSort,
  children,
  label,
}: {
  sortKey: string;
  activeSort: string | null;
  direction?: SortDirection;
  onSort: (sortKey: string) => void;
  children: ReactNode;
  label?: string;
}) {
  const active = activeSort === sortKey;
  const indicator = active ? (direction === "asc" ? "↑" : "↓") : "↕";
  const accessibleLabel =
    label ?? (typeof children === "string" ? children : sortKey);

  return (
    <th
      aria-sort={
        active ? (direction === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        className="sortable-header-button"
        onClick={() => onSort(sortKey)}
        aria-label={`Sort by ${accessibleLabel}`}
      >
        {children} <span aria-hidden="true">{indicator}</span>
      </button>
    </th>
  );
}

/** API-provided classification, always rendered as text as well as color. */
export function SimilarityBadge({
  classification,
}: {
  classification: SimilarityClassification;
}) {
  const label = classificationLabel(classification);
  return (
    <span className={`similarity-band similarity-band-${classification}`}>
      Classification: {label}
    </span>
  );
}

/** Explains the service-provided score bands without duplicating policy thresholds. */
export function SimilarityLegend() {
  return (
    <ul className="similarity-legend" aria-label="Similarity score bands">
      <li>
        <span className="similarity-legend-dot similarity-band-low" />
        Low classification
      </li>
      <li>
        <span className="similarity-legend-dot similarity-band-moderate" />
        Moderate classification
      </li>
      <li>
        <span className="similarity-legend-dot similarity-band-high" />
        High classification · review status is provided by the service
      </li>
    </ul>
  );
}

export function SimilarityRing({
  percentage,
  classification,
  size = "regular",
  label = "Similarity",
}: {
  percentage: string;
  classification?: SimilarityClassification | null;
  size?: "small" | "regular" | "large";
  label?: string;
}) {
  const colors: Record<SimilarityClassification, string> = {
    low: "var(--fern)",
    moderate: "var(--amber)",
    high: "var(--rust)",
  };
  const style = {
    "--score": percentage.replace("%", ""),
    "--ring-color": classification ? colors[classification] : "var(--moss)",
  } as CSSProperties;
  const classificationName = classificationLabel(classification);

  return (
    <div
      className={`similarity-ring ring-${size}${classification ? ` similarity-ring-${classification}` : " similarity-ring-neutral"}`}
      style={style}
      role="img"
      aria-label={`${label}: ${percentage}${classificationName ? `, classification ${classificationName}` : ""}`}
    >
      <span>{percentage}</span>
    </div>
  );
}

export function Pagination({
  meta,
  onPage,
  noun = "records",
  showGoToPage = false,
}: {
  meta: {
    current_page: number;
    from: number | null;
    last_page: number;
    per_page: number;
    to: number | null;
    total: number;
  };
  onPage: (page: number) => void;
  noun?: string;
  showGoToPage?: boolean;
}) {
  const { current_page: page, last_page: lastPage } = meta;
  const pages = paginationItems(page, lastPage);

  return (
    <nav
      className={`admin-pagination${showGoToPage ? " has-go-to-page" : ""}`}
      aria-label="Pagination"
    >
      <span className="pagination-summary">
        Showing {(meta.from ?? 0).toLocaleString()}–
        {(meta.to ?? 0).toLocaleString()} of {meta.total.toLocaleString()}{" "}
        {noun}
      </span>
      <Button
        variant="secondary"
        disabled={page <= 1}
        onClick={() => onPage(Math.max(1, page - 1))}
        aria-label="Previous"
      >
        ← Previous
      </Button>
      <span className="pagination-pages">
        {pages.map((item, index) =>
          item === "ellipsis" ? (
            <span
              key={`ellipsis-${index}`}
              className="pagination-ellipsis"
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <Button
              key={item}
              variant={item === page ? "primary" : "secondary"}
              className="pagination-page"
              aria-label={`Page ${item}`}
              aria-current={item === page ? "page" : undefined}
              onClick={() => onPage(item)}
            >
              {item}
            </Button>
          ),
        )}
      </span>
      <Button
        variant="secondary"
        disabled={page >= lastPage}
        onClick={() => onPage(Math.min(lastPage, page + 1))}
        aria-label="Next"
      >
        Next →
      </Button>
      {showGoToPage && lastPage > 1 && (
        <GoToPageControl
          key={`${page}-${lastPage}-${meta.per_page}-${meta.total}`}
          page={page}
          lastPage={lastPage}
          onPage={onPage}
        />
      )}
    </nav>
  );
}

function GoToPageControl({
  page,
  lastPage,
  onPage,
}: {
  page: number;
  lastPage: number;
  onPage: (page: number) => void;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const errorId = useId();

  function navigate() {
    if (!/^\d+$/.test(draft)) {
      setError(`Enter a whole number from 1 to ${lastPage}.`);
      return;
    }
    const nextPage = Number(draft);
    if (nextPage < 1 || nextPage > lastPage) {
      setError(`Enter a whole number from 1 to ${lastPage}.`);
      return;
    }
    setError("");
    setDraft("");
    if (nextPage !== page) onPage(nextPage);
  }

  return (
    <label className={error ? "pagination-go-to has-error" : "pagination-go-to"}>
      <span>Go to page</span>
      <input
        type="text"
        inputMode="numeric"
        value={draft}
        placeholder={`1–${lastPage}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          if (error) setError("");
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          navigate();
        }}
      />
      {error && (
        <small id={errorId} role="alert">
          {error}
        </small>
      )}
    </label>
  );
}

export function ResultsPerPage({
  value,
  onChange,
  max = 100,
}: {
  value: number;
  onChange: (value: number) => void;
  max?: number;
}) {
  const [draft, setDraft] = useState(value === 10 ? "" : String(value));
  const [error, setError] = useState("");
  const errorId = useId();

  function apply() {
    if (draft === "") {
      setError("");
      if (value !== 10) onChange(10);
      return true;
    }
    if (!/^\d+$/.test(draft)) {
      setError(`Enter a whole number from 1 to ${max}.`);
      return false;
    }
    const next = Number(draft);
    if (next < 1 || next > max) {
      setError(`Enter a whole number from 1 to ${max}.`);
      return false;
    }
    setError("");
    if (next !== value) onChange(next);
    return true;
  }

  return (
    <label
      className={
        error
          ? "results-per-page-control has-error"
          : "results-per-page-control"
      }
    >
      <span>Results per page</span>
      <input
        type="text"
        inputMode="numeric"
        placeholder="10 (default)"
        value={draft}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          if (error) setError("");
        }}
        onBlur={apply}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          apply();
          event.currentTarget.blur();
        }}
      />
      {error && (
        <small id={errorId} role="alert">
          {error}
        </small>
      )}
    </label>
  );
}

function paginationItems(page: number, lastPage: number) {
  if (lastPage <= 7) {
    return Array.from({ length: lastPage }, (_, index) => index + 1);
  }

  const visible = new Set([1, lastPage, page - 1, page, page + 1]);
  if (page <= 2) visible.add(2);
  if (page >= lastPage - 1) visible.add(lastPage - 1);

  const pageNumbers = [...visible]
    .filter((item) => item >= 1 && item <= lastPage)
    .sort((first, second) => first - second);
  const items: Array<number | "ellipsis"> = [];

  pageNumbers.forEach((item, index) => {
    if (index > 0 && item - pageNumbers[index - 1] > 1) {
      items.push("ellipsis");
    }
    items.push(item);
  });

  return items;
}

export function SectionHeading({
  eyebrow,
  title,
  action,
}: {
  eyebrow?: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <div className="empty-state">
      <Search aria-hidden="true" />
      <h3>{title}</h3>
      <p>{message}</p>
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  onSubmit,
  placeholder = "Search titles, authors, or keywords",
  label = "Search the repository",
  large = false,
  submitIcon = "arrow",
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  label?: string;
  large?: boolean;
  submitIcon?: "arrow" | "search";
}) {
  return (
    <form
      className={`search-box ${large ? "search-box-large" : ""}${submitIcon === "search" ? " search-box-submit-icon" : ""}`}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {submitIcon !== "search" && <Search aria-hidden="true" />}
      <label
        className="sr-only"
        htmlFor={large ? "hero-search" : "catalog-search"}
      >
        {label}
      </label>
      <input
        id={large ? "hero-search" : "catalog-search"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <button
          type="button"
          className="search-clear"
          onClick={() => onChange("")}
          aria-label="Clear search"
        >
          <X />
        </button>
      )}
      <Button type="submit">
        {submitIcon === "search" ? (
          <>
            <span className="sr-only">Search</span>
            <Search aria-hidden="true" />
          </>
        ) : (
          <>
            Search <ArrowRight aria-hidden="true" />
          </>
        )}
      </Button>
    </form>
  );
}
