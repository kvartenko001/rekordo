import { useMemo, useState } from "react";
import { cn } from "@/shared/lib/utils";

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
}

interface DonutChartProps {
  data: DonutSlice[];
  format: (v: number) => string;
  totalLabel: string;
  className?: string;
}

const SIZE = 240;
const OUTER = 100;
const INNER = 64;
const GAP_DEG = 1.6;
const LIFT = 8;
// Shades of the theme accent (Settings → Design & style), largest slice the strongest.
const SHADES = [1, 0.72, 0.5, 0.34, 0.22, 0.14];

const shade = (i: number) => `hsl(var(--accent) / ${SHADES[Math.min(i, SHADES.length - 1)]})`;

function polar(r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [SIZE / 2 + r * Math.cos(rad), SIZE / 2 + r * Math.sin(rad)];
}

function sector(start: number, end: number) {
  const large = end - start > 180 ? 1 : 0;
  const [x1, y1] = polar(OUTER, start);
  const [x2, y2] = polar(OUTER, end);
  const [x3, y3] = polar(INNER, end);
  const [x4, y4] = polar(INNER, start);
  return `M ${x1} ${y1} A ${OUTER} ${OUTER} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${INNER} ${INNER} 0 ${large} 0 ${x4} ${y4} Z`;
}

/**
 * Solid donut in the studio's theme colour. Hovering a slice (or its legend row) lifts it
 * out of the ring with a soft shadow; the centre shows that slice's amount and share.
 */
export function DonutChart({ data, format, totalLabel, className }: DonutChartProps) {
  const [active, setActive] = useState<string | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);

  const slices = useMemo(() => {
    const items = data.filter((d) => d.value > 0);
    const gap = items.length > 1 ? GAP_DEG : 0;
    let cursor = 0;
    return items.map((d, i) => {
      const sweep = total ? (d.value / total) * 360 : 0;
      const start = cursor + gap / 2;
      const end = Math.max(start + 0.5, cursor + sweep - gap / 2);
      const mid = ((start + end) / 2 - 90) * (Math.PI / 180);
      cursor += sweep;
      return { ...d, start, end, color: shade(i), dx: Math.cos(mid) * LIFT, dy: Math.sin(mid) * LIFT, pct: total ? (d.value / total) * 100 : 0 };
    });
  }, [data, total]);

  const focus = slices.find((s) => s.key === active);

  return (
    <div className={cn("flex flex-col items-center gap-5", className)}>
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} className="overflow-visible">
          {slices.map((s) => {
            const on = active === s.key;
            return (
              <path
                key={s.key}
                d={sector(s.start, s.end)}
                fill={s.color}
                onMouseEnter={() => setActive(s.key)}
                onMouseLeave={() => setActive(null)}
                className="cursor-pointer"
                style={{
                  transform: on ? `translate(${s.dx}px, ${s.dy}px) scale(1.02)` : "none",
                  transformOrigin: "center",
                  transformBox: "view-box",
                  filter: on ? "drop-shadow(0 8px 14px rgb(0 0 0 / .35)) drop-shadow(0 0 10px hsl(var(--accent) / .25))" : "none",
                  opacity: active && !on ? 0.55 : 1,
                  transition: "transform .25s ease, filter .25s ease, opacity .25s ease",
                }}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <div className="text-xs text-muted-foreground">{focus ? focus.label : totalLabel}</div>
          <div className="mt-0.5 text-2xl font-bold tabular-nums text-foreground">{format(focus ? focus.value : total)}</div>
          {focus && <div className="text-sm font-medium tabular-nums text-muted-foreground">{focus.pct.toFixed(1)}%</div>}
        </div>
      </div>

      <div className="grid w-full grid-cols-2 gap-2">
        {slices.map((s) => (
          <button
            key={s.key}
            type="button"
            onMouseEnter={() => setActive(s.key)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(s.key)}
            onBlur={() => setActive(null)}
            className={cn(
              "flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors",
              active === s.key ? "border-accent/60 bg-muted/60" : "border-border/60",
            )}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{s.label}</span>
            <span className="text-xs font-semibold tabular-nums text-foreground">{s.pct.toFixed(0)}%</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export const donutShade = shade;
