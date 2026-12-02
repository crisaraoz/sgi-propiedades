import { motion, AnimatePresence } from "framer-motion";
import { Building2, Loader2, Search, User } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";

type SearchProperty = {
  id: string;
  name: string;
  address: string;
  locality: string;
};

type SearchOccupant = {
  id: string;
  fullName: string;
  documentId: string;
  leaseId: string;
};

type SearchResponse = {
  properties: SearchProperty[];
  occupants: SearchOccupant[];
};

const DEBOUNCE_MS = 320;

export function SearchBar() {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResponse | null>(null);

  const runSearch = useCallback(async (term: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/search?q=${encodeURIComponent(term)}`);
      if (!res.ok) {
        setResults(null);
        setError("No se pudo buscar");
        return;
      }
      const data = (await res.json()) as SearchResponse;
      setResults(data);
    } catch {
      setResults(null);
      setError("No se pudo buscar");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 1) {
      setResults(null);
      setError(null);
      setLoading(false);
      return;
    }

    const handle = window.setTimeout(() => {
      void runSearch(trimmed);
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(handle);
  }, [query, runSearch]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const trimmed = query.trim();
  const hasResults =
    results &&
    (results.properties.length > 0 || results.occupants.length > 0);
  const showPanel = open && trimmed.length > 0;

  return (
    <div ref={rootRef} className="relative w-full max-w-md">
      <label htmlFor="global-search" className="sr-only">
        Buscar propiedades u ocupantes
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
        <input
          id="global-search"
          type="search"
          autoComplete="off"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          placeholder="Buscar propiedad u ocupante…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] py-2 pl-10 pr-10 text-sm text-[var(--color-text)] outline-none transition placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25"
        />
        {loading ? (
          <Loader2
            className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--color-muted)]"
            aria-hidden
          />
        ) : null}
      </div>

      <AnimatePresence>
        {showPanel ? (
          <motion.div
            id={listId}
            role="listbox"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-50 max-h-80 overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-panel"
          >
            {error ? (
              <p className="px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>
            ) : null}
            {!loading && !error && !hasResults ? (
              <p className="px-3 py-2 text-sm text-[var(--color-muted)]">
                Sin resultados para «{trimmed}»
              </p>
            ) : null}
            {results?.properties.length ? (
              <section className="mb-1">
                <p className="px-3 py-1 text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">
                  Propiedades
                </p>
                <ul className="space-y-0.5">
                  {results.properties.map((p) => (
                    <li key={p.id}>
                      <Link
                        to={`/properties/${p.id}`}
                        role="option"
                        onClick={() => {
                          setOpen(false);
                          setQuery("");
                        }}
                        className="flex items-start gap-2 rounded-lg px-3 py-2 text-left text-sm text-[var(--color-text)] transition hover:bg-[var(--color-surface-soft)]"
                      >
                        <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                        <span>
                          <span className="block font-medium">{p.name}</span>
                          <span className="text-xs text-[var(--color-muted)]">
                            {p.address}, {p.locality}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {results?.occupants.length ? (
              <section>
                <p className="px-3 py-1 text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">
                  Ocupantes
                </p>
                <ul className="space-y-0.5">
                  {results.occupants.map((o) => (
                    <li key={o.id}>
                      <Link
                        to={`/properties`}
                        role="option"
                        state={{ highlightOccupant: o.id }}
                        onClick={() => {
                          setOpen(false);
                          setQuery("");
                        }}
                        className="flex items-start gap-2 rounded-lg px-3 py-2 text-left text-sm text-[var(--color-text)] transition hover:bg-[var(--color-surface-soft)]"
                      >
                        <User className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                        <span>
                          <span className="block font-medium">{o.fullName}</span>
                          <span className="text-xs text-[var(--color-muted)]">
                            {o.documentId}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}