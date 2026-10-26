import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { cx } from "../../utils/cx";
import "./LineChart.css";

export interface LineChartSeries {
  id: string;
  /** Shown in the direct label and the readout. */
  label: string;
  /** Categorical colour slot 1–8 (`--ws-chart-series-<slot>`). Give an entity the same slot everywhere. */
  slot: number;
  /** One value per x position; null = no data there (the line breaks). */
  values: Array<number | null>;
  /** Per x position: the value may still change (drawn dashed). */
  provisional?: boolean[];
}

export interface LineChartProps {
  /** One label per x position (days, weeks…), shown on the axis and in the readout. */
  labels: string[];
  series: LineChartSeries[];
  /** Accessible name of the chart; offer the same numbers as a table next to it. */
  "aria-label": string;
  formatValue?: (value: number) => string;
  /** Plot height in px; the width follows the container. */
  height?: number;
  className?: string;
}

const PAD = { top: 12, right: 96, bottom: 28, left: 44 };
const LABEL_GAP = 16;

/** 0 … a round maximum, in about four steps. */
function ticks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 5, 10]
      .map((factor) => factor * magnitude)
      .find((candidate) => candidate >= raw) ?? raw;
  const result: number[] = [];
  for (let value = 0; value < max + step; value += step) result.push(value);
  return result;
}

const defaultFormat = (value: number) => value.toLocaleString();

/**
 * Line chart over category positions (days, weeks…): 2px lines, a hairline grid,
 * direct labels at each line's end, a crosshair with a readout of every series on
 * hover, and the same readout with ← → when focused. Provisional values are dashed.
 */
export function LineChart({
  labels,
  series,
  formatValue = defaultFormat,
  height = 240,
  className,
  ...props
}: LineChartProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const readoutId = useId();

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const count = labels.length;
  const plotWidth = Math.max(0, width - PAD.left - PAD.right);
  const plotHeight = height - PAD.top - PAD.bottom;
  const max = Math.max(
    0,
    ...series.flatMap((entry) =>
      entry.values.filter((value): value is number => value !== null),
    ),
  );
  const yTicks = ticks(max);
  const top = yTicks[yTicks.length - 1];
  const x = (index: number) =>
    PAD.left + (count <= 1 ? plotWidth / 2 : (index / (count - 1)) * plotWidth);
  const y = (value: number) =>
    PAD.top + plotHeight - (value / top) * plotHeight;

  // Segments between neighbouring points with data; dashed when either end is provisional.
  const paths = series.map((entry) => {
    const solid: string[] = [];
    const dashed: string[] = [];
    entry.values.forEach((value, index) => {
      const next = entry.values[index + 1];
      if (value === null || next === null || next === undefined) return;
      const segment = `M${x(index)},${y(value)}L${x(index + 1)},${y(next)}`;
      (entry.provisional?.[index] || entry.provisional?.[index + 1]
        ? dashed
        : solid
      ).push(segment);
    });
    return { entry, solid: solid.join(""), dashed: dashed.join("") };
  });

  // Direct labels at each line's last point, pushed apart so they do not overlap.
  const endLabels = series
    .map((entry) => {
      const last = entry.values.findLastIndex((value) => value !== null);
      return last < 0
        ? null
        : { entry, index: last, y: y(entry.values[last]!) };
    })
    .filter((label) => label !== null)
    .sort((a, b) => a.y - b.y);
  endLabels.forEach((label, index) => {
    if (index > 0)
      label.y = Math.max(label.y, endLabels[index - 1].y + LABEL_GAP);
  });

  // Every fifth-or-so label on the x axis, always the first and the last.
  const every = Math.max(
    1,
    Math.ceil(count / Math.max(2, Math.floor(plotWidth / 72))),
  );
  const xTicks = labels
    .map((_, index) => index)
    .filter((index) => index % every === 0 || index === count - 1);
  if (
    xTicks.length > 1 &&
    xTicks[xTicks.length - 1] - xTicks[xTicks.length - 2] < every / 2
  )
    xTicks.splice(xTicks.length - 2, 1);

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    if (count === 0 || plotWidth === 0) return;
    const left = event.currentTarget.getBoundingClientRect().left;
    const ratio = (event.clientX - left - PAD.left) / plotWidth;
    setActive(
      Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1)))),
    );
  };

  const step = (event: KeyboardEvent<SVGSVGElement>) => {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      Home: -count,
      End: count,
    };
    if (!(event.key in moves) || count === 0) return;
    event.preventDefault();
    setActive((current) =>
      Math.min(
        count - 1,
        Math.max(0, (current ?? count - 1) + moves[event.key]),
      ),
    );
  };

  const readoutLeft = active === null ? 0 : x(active);
  return (
    <div ref={box} className={cx("ws-line-chart", className)}>
      {width > 0 && (
        <svg
          className="ws-line-chart-svg"
          width={width}
          height={height}
          role="img"
          aria-label={props["aria-label"]}
          aria-describedby={active === null ? undefined : readoutId}
          tabIndex={0}
          onPointerMove={pick}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((current) => current ?? count - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={step}
        >
          {yTicks.map((tick) => (
            <g key={tick}>
              <line
                className="ws-line-chart-grid"
                x1={PAD.left}
                x2={PAD.left + plotWidth}
                y1={y(tick)}
                y2={y(tick)}
              />
              <text
                className="ws-line-chart-tick"
                x={PAD.left - 8}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {formatValue(tick)}
              </text>
            </g>
          ))}
          {xTicks.map((index) => (
            <text
              key={index}
              className="ws-line-chart-tick"
              x={x(index)}
              y={height - 8}
              textAnchor="middle"
            >
              {labels[index]}
            </text>
          ))}

          {active !== null && (
            <line
              className="ws-line-chart-crosshair"
              x1={x(active)}
              x2={x(active)}
              y1={PAD.top}
              y2={PAD.top + plotHeight}
            />
          )}

          {paths.map(({ entry, solid, dashed }) => (
            <g
              key={entry.id}
              style={
                {
                  "--ws-line-chart-color": `var(--ws-chart-series-${entry.slot})`,
                } as CSSProperties
              }
            >
              {solid && <path className="ws-line-chart-line" d={solid} />}
              {dashed && (
                <path
                  className="ws-line-chart-line"
                  data-provisional=""
                  d={dashed}
                />
              )}
              {/* A lone point (no neighbour with data) would be invisible as a line. */}
              {entry.values.map((value, index) =>
                value !== null &&
                (entry.values[index - 1] ?? null) === null &&
                (entry.values[index + 1] ?? null) === null ? (
                  <circle
                    key={index}
                    className="ws-line-chart-dot"
                    cx={x(index)}
                    cy={y(value)}
                    r={2.5}
                  />
                ) : null,
              )}
              {active !== null && entry.values[active] !== null && (
                <circle
                  className="ws-line-chart-marker"
                  cx={x(active)}
                  cy={y(entry.values[active]!)}
                  r={4}
                />
              )}
            </g>
          ))}

          {endLabels.map((label) => (
            <text
              key={label.entry.id}
              className="ws-line-chart-label"
              x={x(label.index) + 8}
              y={label.y}
              dominantBaseline="middle"
            >
              <tspan
                className="ws-line-chart-label-key"
                style={{ fill: `var(--ws-chart-series-${label.entry.slot})` }}
              >
                —{" "}
              </tspan>
              {label.entry.label}
            </text>
          ))}
        </svg>
      )}

      {active !== null && (
        <div
          id={readoutId}
          className="ws-line-chart-readout"
          data-side={readoutLeft > width / 2 ? "left" : "right"}
          style={{ "--ws-line-chart-x": `${readoutLeft}px` } as CSSProperties}
        >
          <div className="ws-line-chart-readout-title">{labels[active]}</div>
          {series.map((entry) => (
            <div key={entry.id} className="ws-line-chart-readout-row">
              <span
                className="ws-line-chart-readout-key"
                style={{ background: `var(--ws-chart-series-${entry.slot})` }}
                aria-hidden="true"
              />
              <strong className="ws-line-chart-readout-value">
                {entry.values[active] === null
                  ? "—"
                  : formatValue(entry.values[active]!)}
              </strong>
              <span className="ws-line-chart-readout-label">
                {entry.label}
                {entry.provisional?.[active] &&
                  entry.values[active] !== null &&
                  " (may change)"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
