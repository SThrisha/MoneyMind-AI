import { useEffect, useState } from "react";
import { accountApi, savingsApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatDate } from "../utils/format";

export default function SavingsPage() {
  const { activeWorkspace } = useAuth();
  const [goals, setGoals] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");

  const [contribGoal, setContribGoal] = useState(null);
  const [contribAmount, setContribAmount] = useState("");
  const [contribAccountId, setContribAccountId] = useState("");

  const loadData = async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    try {
      const [gRes, aRes] = await Promise.all([
        savingsApi.list(activeWorkspace.id),
        accountApi.list(activeWorkspace.id),
      ]);
      setGoals(gRes.goals || []);
      setAccounts(aRes.accounts || []);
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
      await savingsApi.create({
        workspaceId: activeWorkspace.id,
        name: name.trim(),
        targetAmount: Number(targetAmount),
        targetDate: targetDate || null,
      });
      setName("");
      setTargetAmount("");
      setTargetDate("");
      setSuccess("Savings goal created.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleContribute = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await savingsApi.contribute(contribGoal.id, {
        amount: Number(contribAmount),
        accountId: contribAccountId ? Number(contribAccountId) : null,
      });
      setContribGoal(null);
      setContribAmount("");
      setContribAccountId("");
      setSuccess("Contribution added!");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this savings goal?")) return;
    try {
      await savingsApi.remove(id);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Savings Goals</h1>
        <p className="text-sm text-slate-500">
          Set targets and track contributions for {activeWorkspace?.name}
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
          <h2 className="text-base font-semibold text-slate-900">New Savings Goal</h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Goal Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Emergency Fund"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Target Amount</label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="100000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Target Date (Optional)
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            Create Goal
          </button>
        </form>

        <div className="space-y-4 lg:col-span-2">
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading savings goals...
            </div>
          ) : goals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No savings goals yet.
            </div>
          ) : (
            goals.map((g) => (
              <div
                key={g.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{g.name}</h3>
                    <p className="text-xs text-slate-500">
                      Target Date: {formatDate(g.targetDate)} • Status: {g.status}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setContribGoal(g)}
                      className="rounded-lg bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      + Contribute
                    </button>
                    <button
                      onClick={() => handleDelete(g.id)}
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${g.progressPercent}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-xs text-slate-600">
                  <span>Saved: {formatCurrency(g.currentAmount)}</span>
                  <span>{g.progressPercent}%</span>
                  <span>Target: {formatCurrency(g.targetAmount)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {contribGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="mb-4 text-lg font-bold text-slate-900">
              Contribute to {contribGoal.name}
            </h2>
            <form onSubmit={handleContribute} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Amount</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={contribAmount}
                  onChange={(e) => setContribAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Deduct from Account (Optional)
                </label>
                <select
                  value={contribAccountId}
                  onChange={(e) => setContribAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Do not deduct from an account</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatCurrency(a.balance)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setContribGoal(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  Add Contribution
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
