function ResumeHistoryTable({ resumes }) {
    return (
        <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 p-6 rounded-2xl mt-10">
            <h2 className="text-xl font-semibold mb-4">Resume Analysis History</h2>

            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead>
                        <tr className="border-b border-slate-700 text-slate-400">
                            <th className="py-2">File</th>
                            <th>Role</th>
                            <th>Score</th>
                            <th>Date</th>
                        </tr>
                    </thead>
                    <tbody>
                        {resumes.map((r, i) => (
                            <tr key={i} className="border-b border-slate-800">
                                <td className="py-3">{r.fileName}</td>
                                <td>{r.role}</td>
                                <td className={
                                    r.evaluationStatus === "NEEDS_REVIEW" || r.canReliablyEvaluate === false
                                        ? "text-amber-400 font-medium"
                                        : r.evaluationStatus === "PARTIAL_EVALUATION"
                                            ? "text-blue-400 font-medium"
                                            : "text-green-400 font-medium"
                                }>
                                    {r.evaluationStatus === "NEEDS_REVIEW" || r.canReliablyEvaluate === false
                                        ? "Requirements need review"
                                        : r.evaluationStatus === "PARTIAL_EVALUATION"
                                            ? `${r.matchScore}% (Verified only · ${r.unverifiableCount ?? r.unverifiableRequirements?.length ?? 0} unverified)`
                                            : `${r.matchScore}%`}
                                </td>
                                <td className="text-slate-400">
                                    {new Date(r.createdAt).toLocaleDateString()}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {resumes.length === 0 && (
                    <p className="text-slate-400 mt-4">No resume history yet.</p>
                )}
            </div>
        </div>
    );
}

export default ResumeHistoryTable;
