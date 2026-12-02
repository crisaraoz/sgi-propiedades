type Props = { title: string };

export function ModulePlaceholder({ title }: Props) {
  return (
    <p className="text-[var(--color-muted)]">
      El módulo <span className="text-[var(--color-muted)]">{title}</span> se integrará en
      las próximas tareas.
    </p>
  );
}