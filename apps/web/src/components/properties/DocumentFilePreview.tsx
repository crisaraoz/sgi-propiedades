import { FileText, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { apiFetch } from "../../lib/api";

type Props = {
  documentId: string;
  mimeType: string;
  originalName: string;
};

export function DocumentFilePreview({
  documentId,
  mimeType,
  originalName,
}: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const isImage = mimeType.startsWith("image/");
  const isPdf = mimeType === "application/pdf";

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);
    setError(false);
    setUrl(null);

    (async () => {
      try {
        const res = await apiFetch(`/documents/${documentId}/file`);
        if (!res.ok) {
          if (!cancelled) setError(true);
          return;
        }
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setUrl(objectUrl);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [documentId]);

  if (loading) {
    return (
      <div className="flex h-32 items-center justify-center rounded-lg bg-[var(--color-surface-soft)]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--color-muted)]" />
      </div>
    );
  }

  if (error || !url) {
    return (
      <p className="text-xs text-[var(--color-danger)]">No se pudo cargar el archivo.</p>
    );
  }

  if (isImage) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block">
        <img
          src={url}
          alt={originalName}
          className="max-h-48 w-full rounded-lg object-cover"
        />
      </a>
    );
  }

  if (isPdf) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-3 py-2 text-sm text-[var(--color-accent)] transition hover:bg-[var(--color-accent-soft)]"
      >
        <FileText className="h-4 w-4" />
        Ver PDF
      </a>
    );
  }

  return (
    <a
      href={url}
      download={originalName}
      className="text-sm text-[var(--color-accent)] hover:underline"
    >
      Descargar
    </a>
  );
}