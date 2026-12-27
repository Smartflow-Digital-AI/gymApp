/**
 * Shared chart tokens.
 *
 * The series colours were validated with the dataviz palette checker against
 * the dark chart surface (#131316): OKLCH lightness band, chroma floor,
 * adjacent-pair CVD separation (protan/deutan/tritan), normal-vision floor and
 * contrast all pass. If you change them, re-validate — don't eyeball it.
 */
export const CHART = {
  grid: "hsl(240 5% 16%)",
  axis: "hsl(240 5% 45%)",
  text: "hsl(240 5% 60%)",
  surface: "hsl(240 7% 8%)",
  /** Single-series accent. */
  primary: "hsl(72 100% 52%)",
  /** Categorical, in fixed order. Never cycle past the end. */
  series: ["hsl(200 80% 48%)", "hsl(34 78% 47%)", "hsl(273 60% 62%)"],
  protein: "hsl(200 80% 48%)",
  carbs: "hsl(34 78% 47%)",
  fat: "hsl(273 60% 62%)",
  muted: "hsl(240 5% 30%)",
} as const;

export const axisProps = {
  stroke: CHART.axis,
  tick: { fill: CHART.text, fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

export const tooltipStyle = {
  contentStyle: {
    background: "hsl(240 7% 12%)",
    border: "1px solid hsl(240 5% 20%)",
    borderRadius: 10,
    fontSize: 12,
    padding: "8px 10px",
  },
  labelStyle: { color: CHART.text, marginBottom: 2 },
  itemStyle: { color: "hsl(0 0% 98%)" },
  cursor: { stroke: CHART.axis, strokeDasharray: "3 3" },
} as const;
