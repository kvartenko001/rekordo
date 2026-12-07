import { useEffect, useId, useMemo, useState } from "react";
import { cn } from "@/shared/lib/utils";

export interface NeonSlice {
  key: string;
  label: string;
  value: number;
  /** any CSS colour; neon looks best with saturated hues */
  color: string;
}

interface NeonDonutProps {
  data: NeonSlice[];
  /** formats values in the centre and legend */
  format: (v: number) => string;
  totalLabel: string;
  className?: string;
}

const SIZE = 260;
const R = 92;
const STROKE = 18;
const GAP_DEG = 3.5;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(start: number, end: number) {
  const c = SIZE / 2;
  const a = polar(c, c, R, end);
  const b = polar(c, c, R, start);
  const large = end - start > 180 ? 1 : 0;
  return `M ${a.x} ${a.y} A ${R} ${R} 0 ${large} 0 ${b.x} ${b.y}`;
}

/**
 * Glowing neon ring: each slice is a rounded arc with a blurred halo, a gradient core
 * and a bright inner line. Draws itself in on mount; hovering a slice or legend row
 * lights it up and shows its figures in the centre.
 */
export function NeonDonut({ data, format, totalLabel, className }: NeonDonutProps) {
  const uid = useId().replace(/:/g, "");
  const [active, setActive] = useState<string | null>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const t = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const total = data.reduce((s, d) => s + d.value, 0);

  const arcs = useMemo(() => {
    const items = data.filter((d) => d.value > 0);
    const gap = items.length > 1 ? GAP_DEG : 0;
    let cursor = 0;
    return items.map((d) => {
      const sweep = total ? (d.value / total) * 360 : 0;
      const start = cursor + gap / 2;
      const end = Math.max(start + 0.6, cursor + sweep - gap / 2);
      cursor += sweep;
      const len = ((end - start) / 360) * 2 * Math.PI * R;
      return { ...d, start, end, len, pct: total ? (d.value / total) * 100 : 0 };
    });
  }, [data, total]);

  const focus = arcs.find((a) => a.key === active);

  return (
    <div className={cn("flex flex-col items-center gap-5", className)}>
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} className="overflow-visible">
          <defs>
            <filter id={`glow-${uid}`} filterUnits="userSpaceOnUse" x={-30} y={-30} width={SIZE + 60} height={SIZE + 60}>
              <feGaussianBlur stdDeviation="9" result="b1" />
              <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="b2" />
              <feMerge>
                <feMergeNode in="b1" />
                <feMergeNode in="b2" />
              </feMerge>
            </filter>
            {arcs.map((a) => (
              <linearGradient key={a.key} id={`g-${uid}-${a.key}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={a.color} stopOpacity="1" />
                <stop offset="100%" stopColor={a.color} stopOpacity="0.55" />
              </linearGradient>
            ))}
            <radialGradient id={`core-${uid}`}>
              <stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity="0.10" />
              <stop offset="70%" stopColor="hsl(var(--accent))" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* faint track + ambient glow in the middle */}
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R - 20} fill={`url(#core-${uid})`} />
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="hsl(var(--muted-foreground))" strokeOpacity="0.08" strokeWidth={STROKE} />
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R + STROKE / 2 + 8} fill="none" stroke="hsl(var(--muted-foreground))" strokeOpacity="0.07" strokeDasharray="2 6" />

          {arcs.map((a, i) => {
            const dim = active && active !== a.key;
            const lit = active === a.key;
            const common = {
              d: arcPath(a.start, a.end),
              fill: "none",
              strokeLinecap: "round" as const,
              strokeDasharray: a.len,
              strokeDashoffset: drawn ? 0 : a.len,
              style: {
                transition: `stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1) ${i * 0.12}s, opacity .25s, stroke-width .25s`,
              },
            };
            return (
              <g
                key={a.key}
                onMouseEnter={() => setActive(a.key)}
                onMouseLeave={() => setActive(null)}
                className="cursor-pointer"
                opacity={dim ? 0.28 : 1}
                style={{ transition: "opacity .25s" }}
              >
                {/* halo */}
                <path {...common} stroke={a.color} strokeWidth={lit ? STROKE + 10 : STROKE + 4} strokeOpacity={lit ? 0.75 : 0.5} filter={`url(#glow-${uid})`} />
                {/* body */}
                <path {...common} stroke={`url(#g-${uid}-${a.key})`} strokeWidth={lit ? STROKE + 3 : STROKE} />
                {/* hot inner line */}
                <path {...common} stroke="white" strokeOpacity={lit ? 0.9 : 0.55} strokeWidth={2} />
              </g>
            );
          })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <div
            className="text-[11px] uppercase tracking-wide"
            style={{ color: focus?.color ?? "hsl(var(--muted-foreground))" }}
          >
            {focus ? focus.label : totalLabel}
          </div>
          <div
            className="mt-1 text-2xl font-bold text-foreground tabular-nums"
            style={{ textShadow: `0 0 18px ${focus?.color ?? "hsl(var(--accent))"}` }}
          >
            {format(focus ? focus.value : total)}
          </div>
          {focus && (
            <div className="text-sm font-semibold tabular-nums" style={{ color: focus.color }}>
              {focus.pct.toFixed(1)}%
            </div>
          )}
        </div>
      </div>

      <div className="grid w-full grid-cols-2 gap-2">
        {arcs.map((a) => (
          <button
            key={a.key}
            type="button"
            onMouseEnter={() => setActive(a.key)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(a.key)}
            onBlur={() => setActive(null)}
            className={cn(
              "flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors",
              active === a.key ? "border-transparent bg-muted/60" : "border-border/60",
            )}
            style={active === a.key ? { boxShadow: `0 0 0 1px ${a.color}, 0 0 16px -2px ${a.color}` } : undefined}
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: a.color, boxShadow: `0 0 8px 2px ${a.color}` }}
            />
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{a.label}</span>
            <span className="text-xs font-semibold tabular-nums text-foreground">{a.pct.toFixed(0)}%</span>
          </button>
        ))}
      </div>
    </div>
  );
}
