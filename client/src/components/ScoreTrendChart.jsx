import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
});

const fullDateFormatter = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function ChartTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-xl bg-[#131312] text-[#F5F5F0] px-3.5 py-2.5 shadow-xl border border-white/10 text-xs min-w-[200px]">
      <p className="text-[#A3A39E]">{point.fullDate}</p>
      <p className="font-semibold text-[#F5F5F0] mt-0.5">{point.role || "Unknown Role"}</p>
      <p className="mt-1.5 font-mono font-bold text-[#77D896] tabular-nums">
        Score: {point.score}%
      </p>
    </div>
  );
}

export default function ScoreTrendChart({ resumes = [] }) {
  const chartData = [...resumes]
    .reverse()
    .filter(
      (r) =>
        r.matchScore !== null &&
        r.matchScore !== undefined &&
        r.evaluationStatus !== "NEEDS_REVIEW" &&
        r.canReliablyEvaluate !== false
    )
    .map((r, index) => {
      const parsedDate = new Date(r.createdAt);
      const validDate = !Number.isNaN(parsedDate.getTime());
      return {
        id: index + 1,
        score: Number(r.matchScore),
        role: r.role || "Unknown Role",
        evaluationStatus: r.evaluationStatus,
        date: validDate ? shortDateFormatter.format(parsedDate) : `#${index + 1}`,
        fullDate: validDate ? fullDateFormatter.format(parsedDate) : "Unknown date",
      };
    });

  return (
    <section
      aria-label="Match Score Trend"
      className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-6 sm:p-8 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708] mb-1">
            Score Trajectory
          </p>
          <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
            Match Score Trend
          </h2>
          <p className="text-xs text-[#5C5C62] mt-1">
            Track how your resume match score progresses across each new evaluation.
          </p>
        </div>

        <div className="sm:text-right">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#5C5C62]">
            Latest Evaluable Score
          </p>
          <p className="text-2xl font-bold text-[#15803D] tabular-nums">
            {chartData.length > 0 ? `${chartData[chartData.length - 1].score}%` : "N/A"}
          </p>
        </div>
      </div>

      {chartData.length === 0 ? (
        <p className="text-sm text-[#5C5C62] py-10 text-center">
          No numerically evaluable analyses recorded yet.
        </p>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 4 }}>
              <defs>
                <linearGradient id="studioMintGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#15803D" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#77D896" stopOpacity={0.02} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="rgba(29,29,31,0.08)" vertical={false} />

              <XAxis
                dataKey="date"
                tick={{ fill: "#5C5C62", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />

              <YAxis
                domain={[0, 100]}
                tick={{ fill: "#5C5C62", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />

              <Tooltip
                cursor={{
                  stroke: "#15803D",
                  strokeWidth: 1,
                  strokeDasharray: "4 4",
                }}
                content={<ChartTooltip />}
              />

              <Area
                type="monotone"
                dataKey="score"
                stroke="#15803D"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#studioMintGradient)"
                dot={{
                  r: 3.5,
                  fill: "#15803D",
                  strokeWidth: 2,
                  stroke: "#DCFCE7",
                }}
                activeDot={{
                  r: 6,
                  fill: "#131312",
                  stroke: "#77D896",
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
