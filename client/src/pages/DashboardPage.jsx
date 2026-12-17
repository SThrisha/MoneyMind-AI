import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { reportApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatDate } from "../utils/format";

const CHART_COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

function SummaryCard({ title, amount, subtitle, accent }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <span className={`h-2.5 w-2.5 rounded-full ${accent}`} />
      </div>
      <h2 className="mt-3 text-2xl font-bold text-slate-900">{formatCurrency(amount)}</h2>
      {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
    </div>
  );
}

export default function DashboardPage() {
  const { activeWorkspace } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!activeWorkspace?.id) return;
    let cancelled = false;

    setLoading(true);
    setError("");
    reportApi
      .dashboard(activeWorkspace.id)
      .then((res) => {
        if (!cancelled) setData(res.dashboard);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Failed to load dashboard");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeWorkspace?.id]);

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading workspace analytics...
      </div>
    );
  }

  if (error) {
    return (
      <div className="m-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const { summary, accounts, recentTransactions, categoryBreakdown, monthlyTrends, budgetSummary, savingsGoals } =
    data;

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Financial Dashboard</h1>
          <p className="text-sm text-slate-500">
            Live overview for {activeWorkspace?.name} ({activeWorkspace?.type})
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/transactions"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
          >
            + Add Transaction
          </Link>
          <Link
            to="/assistant"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Ask AI Assistant
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <SummaryCard
          title="Total Balance"
          amount={summary.totalBalance}
          subtitle={`${accounts.length} account(s)`}
          accent="bg-slate-900"
        />
        <SummaryCard
          title="Monthly Income"
          amount={summary.totalIncome}
          subtitle="Current month"
          accent="bg-emerald-500"
        />
        <SummaryCard
          title="Monthly Expenses"
          amount={summary.totalExpenses}
          subtitle="Current month"
          accent="bg-rose-500"
        />
        <SummaryCard
          title="Monthly Savings"
          amount={summary.monthlySavings}
          subtitle="Income - Expenses"
          accent="bg-blue-500"
        />
        <SummaryCard
          title="Total Goal Savings"
          amount={summary.totalSavings}
          subtitle={`${savingsGoals.length} goal(s)`}
          accent="bg-violet-500"
        />
        <SummaryCard
          title="Available Budget"
          amount={summary.availableBudget}
          subtitle={`${budgetSummary.length} active budget(s)`}
          accent="bg-amber-500"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="mb-4 text-base font-semibold text-slate-900">
            6-Month Income vs Expenses
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 text-base font-semibold text-slate-900">
            Spending Breakdown (This Month)
          </h3>
          {categoryBreakdown.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-sm text-slate-400">
              No categorized expenses this month yet.
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {categoryBreakdown.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={entry.color || CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatCurrency(val)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Recent Transactions</h3>
            <Link to="/transactions" className="text-sm font-medium text-emerald-600 hover:underline">
              View all
            </Link>
          </div>
          {recentTransactions.length === 0 ? (
            <p className="text-sm text-slate-400">No transactions recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {tx.description || tx.category?.name || tx.type}
                    </p>
                    <p className="text-xs text-slate-500">
                      {tx.account?.name} • {tx.category?.name || "Uncategorized"} • {formatDate(tx.date)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-semibold ${
                      tx.type === "INCOME"
                        ? "text-emerald-600"
                        : tx.type === "EXPENSE"
                        ? "text-rose-600"
                        : "text-blue-600"
                    }`}
                  >
                    {tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "-" : ""}
                    {formatCurrency(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Accounts</h3>
              <Link to="/accounts" className="text-sm font-medium text-emerald-600 hover:underline">
                Manage
              </Link>
            </div>
            {accounts.length === 0 ? (
              <p className="text-sm text-slate-400">No accounts added yet.</p>
            ) : (
              <div className="space-y-2.5">
                {accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-800">{acc.name}</p>
                      <p className="text-xs text-slate-500">
                        {acc.type}
                        {acc.institution ? ` • ${acc.institution}` : ""}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-slate-900">
                      {formatCurrency(acc.balance, acc.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Budget & Savings Highlights</h3>
              <Link to="/budgets" className="text-sm font-medium text-emerald-600 hover:underline">
                Details
              </Link>
            </div>
            {budgetSummary.length === 0 && savingsGoals.length === 0 ? (
              <p className="text-sm text-slate-400">No budgets or savings goals yet.</p>
            ) : (
              <div className="space-y-3">
                {budgetSummary.slice(0, 3).map((b) => (
                  <div key={b.id}>
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>{b.name}</span>
                      <span>
                        {formatCurrency(b.spent)} / {formatCurrency(b.amount)}
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          b.alertStatus === "EXCEEDED"
                            ? "bg-rose-500"
                            : b.alertStatus === "WARNING"
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                        }`}
                        style={{ width: `${Math.min(100, b.percentUsed)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
