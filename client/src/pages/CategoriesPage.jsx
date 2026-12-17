import { useEffect, useState } from "react";
import { categoryApi } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function CategoriesPage() {
  const { activeWorkspace } = useAuth();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [name, setName] = useState("");
  const [type, setType] = useState("EXPENSE");
  const [color, setColor] = useState("#10b981");
  const [submitting, setSubmitting] = useState(false);

  const loadCategories = async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    try {
      const res = await categoryApi.list(activeWorkspace.id);
      setCategories(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, [activeWorkspace?.id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      await categoryApi.create({
        workspaceId: activeWorkspace.id,
        name: name.trim(),
        type,
        color,
      });
      setName("");
      setSuccess("Category created successfully.");
      await loadCategories();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const incomeCategories = categories.filter((c) => c.type === "INCOME");
  const expenseCategories = categories.filter((c) => c.type === "EXPENSE");

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Categories</h1>
        <p className="text-sm text-slate-500">
          Organize income and expenses for {activeWorkspace?.name}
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
          <h2 className="text-base font-semibold text-slate-900">Create Category</h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Groceries, Salary"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="EXPENSE">Expense</option>
              <option value="INCOME">Income</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Color</label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-lg border border-slate-300 p-1"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? "Creating..." : "Create Category"}
          </button>
        </form>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-base font-semibold text-emerald-700">
              Income Categories ({incomeCategories.length})
            </h3>
            {loading ? (
              <p className="text-sm text-slate-400">Loading...</p>
            ) : incomeCategories.length === 0 ? (
              <p className="text-sm text-slate-400">No income categories yet.</p>
            ) : (
              <div className="space-y-2">
                {incomeCategories.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800"
                  >
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: c.color || "#10b981" }}
                    />
                    {c.name}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-base font-semibold text-rose-700">
              Expense Categories ({expenseCategories.length})
            </h3>
            {loading ? (
              <p className="text-sm text-slate-400">Loading...</p>
            ) : expenseCategories.length === 0 ? (
              <p className="text-sm text-slate-400">No expense categories yet.</p>
            ) : (
              <div className="space-y-2">
                {expenseCategories.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800"
                  >
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: c.color || "#ef4444" }}
                    />
                    {c.name}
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
