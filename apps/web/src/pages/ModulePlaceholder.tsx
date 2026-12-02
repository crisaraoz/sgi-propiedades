type Props = { title: string };

export function ModulePlaceholder({ title }: Props) {
  return (
    <p className="text-slate-400">
      El módulo <span className="text-slate-300">{title}</span> se integrará en
      las próximas tareas.
    </p>
  );
}