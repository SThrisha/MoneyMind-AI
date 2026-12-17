import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { reportApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency } from "../utils/format";

export default function ReportsPage() {
  const { activeWorkspace } = useAuth();
  const [period, setPeriod] = useState("monthly");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    setError("");
    try {
      const res = await reportApi.summary({
        workspaceId: activeWorkspace.id,
        period,
        ...(period === "custom" ? { startDate, endDate } : {}),
      });
      setReport(res.report);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (period !== "custom" || (startDate && endDate)) {
      loadReport();
    }
  }, [activeWorkspace?.id, period, startDate, endDate]);

  const handleExportCsv = async () => {
    try {
      const csv = await reportApi.exportCsv({
        workspaceId: activeWorkspace.id,
        period,
        ...(period === "custom" ? { startDate, endDate } : {}),
      });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `moneymind-report-${activeWorkspace.id}-${period}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Financial Reports</h1>
          <p className="text-sm text-slate-500">
            Analyze income, expenses, accounts, and budgets for {activeWorkspace?.name}
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Export CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {["daily", "weekly", "monthly", "yearly", "custom"].map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium capitalize ${
              period === p
                ? "bg-emerald-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {p}
          </button>
        ))}

        {period === "custom" && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <span className="text-xs text-slate-500">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Generating report...</div>
      ) : (
        report && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs text-slate-500">Income</p>
                <p className="mt-2 text-2xl font-bold text-emerald-600">
                  {formatCurrency(report.totals.income)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs text-slate-500">Expenses</p>
                <p className="mt-2 text-2xl font-bold text-rose-600">
                  {formatCurrency(report.totals.expenses)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs text-slate-500">Net Savings</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {formatCurrency(report.totals.netSavings)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs text-slate-500">Transactions</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {report.totals.transactionCount}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="mb-4 text-base font-semibold text-slate-900">
                  Category Breakdown
                </h3>
                {report.byCategory.length === 0 ? (
                  <p className="text-sm text-slate-400">No category activity in this period.</p>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report.byCategory}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="categoryName" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip formatter={(val) => formatCurrency(val)} />
                        <Bar dataKey="total" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="mb-4 text-base font-semibold text-slate-900">Account Summary</h3>
                <div className="space-y-3">
                  {report.byAccount.map((acc) => (
                    <div
                      key={acc.accountId}
                      className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">{acc.accountName}</p>
                        <p className="text-xs text-slate-500">
                          In: {formatCurrency(acc.income)} • Out: {formatCurrency(acc.expenses)}
                        </p>
                      </div>
                      <span className="font-bold text-slate-900">
                        {formatCurrency(acc.currentBalance)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
