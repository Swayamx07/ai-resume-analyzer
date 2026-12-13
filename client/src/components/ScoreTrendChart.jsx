import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from "recharts";

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short"
});

const fullDateFormatter = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
});

function ScoreTrendChart({ resumes }) {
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
                fullDate: validDate ? fullDateFormatter.format(parsedDate) : "Unknown date"
            };
        });

    return (
        <section
            aria-label="Match Score Trend"
            className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-5"
        >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold text-slate-100">
                        Match Score Trend
                    </h2>
                    <p className="text-sm text-slate-400 mt-1">
                        Chronological trend across numerically evaluable resume runs (review-only roles excluded).
                    </p>
                </div>

                <div className="sm:text-right">
                    <p className="text-xs text-slate-400">Latest Evaluable Score</p>
                    <p className="text-2xl font-bold text-sky-400 tabular-nums">
                        {chartData.length > 0 ? `${chartData[chartData.length - 1].score}%` : "N/A"}
                    </p>
                </div>
            </div>

            {chartData.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                    No numerically evaluable analyses recorded yet.
                </p>
            ) : (
                <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                            data={chartData}
                            margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                        >
                            <defs>
                                <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.35} />
                                    <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                                </linearGradient>
                            </defs>

                            <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />

                            <XAxis
                                dataKey="date"
                                stroke="#94a3b8"
                                tick={{ fontSize: 12 }}
                                axisLine={false}
                                tickLine={false}
                                minTickGap={24}
                            />

                            <YAxis
                                stroke="#94a3b8"
                                tick={{ fontSize: 12 }}
                                axisLine={false}
                                tickLine={false}
                                domain={[0, 100]}
                            />

                            <Tooltip
                                cursor={{
                                    stroke: "#3b82f6",
                                    strokeWidth: 1,
                                    strokeDasharray: "4 4"
                                }}
                                content={({ active, payload }) => {
                                    if (!active || !payload || !payload.length) return null;
                                    const data = payload[0].payload;
                                    return (
                                        <div className="bg-[#090D16] border border-slate-600/40 rounded-xl p-3.5 shadow-xl min-w-[210px] space-y-1.5">
                                            <p className="text-xs text-slate-400">{data.fullDate}</p>
                                            <p className="text-sm font-medium text-slate-100">{data.role}</p>
                                            <p className="text-lg font-semibold text-sky-400 tabular-nums">
                                                Score: {data.score}%
                                            </p>
                                        </div>
                                    );
                                }}
                            />

                            <Area
                                type="monotone"
                                dataKey="score"
                                stroke="#3b82f6"
                                strokeWidth={2.5}
                                fill="url(#scoreGradient)"
                                dot={{
                                    r: 3.5,
                                    fill: "#3b82f6",
                                    strokeWidth: 2,
                                    stroke: "#93c5fd"
                                }}
                                activeDot={{
                                    r: 6,
                                    fill: "#60a5fa",
                                    stroke: "#dbeafe",
                                    strokeWidth: 2
                                }}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            )}
        </section>
    );
}

export default ScoreTrendChart;
