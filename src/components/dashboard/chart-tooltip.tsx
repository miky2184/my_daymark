/** Shared tooltip chrome for Recharts and custom SVG charts. */
export function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="pointer-events-none min-w-36 rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 font-semibold text-text">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center justify-between gap-4 text-muted">
          <span className="flex items-center gap-1.5">
            {r.color && <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />}
            {r.label}
          </span>
          <span className="font-semibold tabular-nums text-text">{r.value}</span>
        </p>
      ))}
    </div>
  );
}
