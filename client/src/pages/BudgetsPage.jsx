import { useEffect, useState } from "react";
import { budgetApi, categoryApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency } from "../utils/format";

export default function BudgetsPage() {
  const { activeWorkspace } = useAuth();
  const [budgets, setBudgets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState("MONTHLY");
  const [categoryId, setCategoryId] = useState("");

  const loadData = async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    try {
      const [bRes, cRes] = await Promise.all([
        budgetApi.list(activeWorkspace.id),
        categoryApi.list(activeWorkspace.id),
      ]);
      setBudgets(bRes.budgets || []);
      setCategories((cRes.data || []).filter((c) => c.type === "EXPENSE"));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeWorkspace?.id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await budgetApi.create({
        workspaceId: activeWorkspace.id,
        name: name.trim(),
        amount: Number(amount),
        period,
        categoryId: categoryId ? Number(categoryId) : null,
      });
      setName("");
      setAmount("");
      setCategoryId("");
      setSuccess("Budget created.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this budget?")) return;
    try {
      await budgetApi.remove(id);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Budgets</h1>
        <p className="text-sm text-slate-500">
          Set spending limits and monitor real-time progress for {activeWorkspace?.name}
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-semibold text-slate-900">Create Budget</h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Budget Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Monthly Groceries"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Limit Amount</label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="5000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Period</label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
              <option value="YEARLY">Yearly</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Expense Category (Optional)
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All Workspace Expenses</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            Create Budget
          </button>
        </form>

        <div className="space-y-4 lg:col-span-2">
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading budgets...
            </div>
          ) : budgets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No budgets yet. Create one to start tracking spending limits.
            </div>
          ) : (
            budgets.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{b.name}</h3>
                    <p className="text-xs text-slate-500">
                      {b.period} • {b.category?.name || "All Categories"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        b.alertStatus === "EXCEEDED"
                          ? "bg-rose-100 text-rose-700"
                          : b.alertStatus === "WARNING"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {b.alertStatus}
                    </span>
                    <button
                      onClick={() => handleDelete(b.id)}
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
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
                <div className="mt-2 flex justify-between text-xs text-slate-600">
                  <span>Spent: {formatCurrency(b.spent)}</span>
                  <span>Remaining: {formatCurrency(b.remaining)}</span>
                  <span>Limit: {formatCurrency(b.amount)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
