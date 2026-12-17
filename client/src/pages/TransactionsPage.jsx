import { useEffect, useState } from "react";
import { accountApi, categoryApi, importApi, transactionApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatDate } from "../utils/format";

export default function TransactionsPage() {
  const { activeWorkspace } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [accountFilter, setAccountFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  // Add/Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [form, setForm] = useState({
    type: "EXPENSE",
    accountId: "",
    destinationAccountId: "",
    categoryId: "",
    amount: "",
    description: "",
    date: new Date().toISOString().split("T")[0],
  });

  // CSV Import Modal
  const [showImport, setShowImport] = useState(false);
  const [importAccountId, setImportAccountId] = useState("");
  const [csvText, setCsvText] = useState("");
  const [previewData, setPreviewData] = useState(null);
  const [importing, setImporting] = useState(false);

  const loadMetadata = async () => {
    if (!activeWorkspace?.id) return;
    const [accRes, catRes] = await Promise.all([
      accountApi.list(activeWorkspace.id),
      categoryApi.list(activeWorkspace.id),
    ]);
    setAccounts(accRes.accounts || []);
    setCategories(catRes.data || []);
    if (accRes.accounts?.[0]) {
      setImportAccountId((prev) => prev || String(accRes.accounts[0].id));
    }
  };

  const loadTransactions = async (targetPage = page) => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    try {
      const res = await transactionApi.list({
        workspaceId: activeWorkspace.id,
        search,
        type: typeFilter,
        accountId: accountFilter,
        startDate,
        endDate,
        page: targetPage,
        limit: 15,
      });
      setTransactions(res.transactions || []);
      setPagination(res.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMetadata();
  }, [activeWorkspace?.id]);

  useEffect(() => {
    loadTransactions(page);
  }, [activeWorkspace?.id, search, typeFilter, accountFilter, startDate, endDate, page]);

  const openCreateModal = () => {
    setEditingTx(null);
    setForm({
      type: "EXPENSE",
      accountId: accounts[0]?.id ? String(accounts[0].id) : "",
      destinationAccountId: accounts[1]?.id ? String(accounts[1].id) : "",
      categoryId: "",
      amount: "",
      description: "",
      date: new Date().toISOString().split("T")[0],
    });
    setShowModal(true);
  };

  const openEditModal = (tx) => {
    setEditingTx(tx);
    setForm({
      type: tx.type,
      accountId: String(tx.accountId),
      destinationAccountId: tx.destinationAccountId ? String(tx.destinationAccountId) : "",
      categoryId: tx.categoryId ? String(tx.categoryId) : "",
      amount: String(tx.amount),
      description: tx.description || "",
      date: new Date(tx.date).toISOString().split("T")[0],
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      const payload = {
        workspaceId: activeWorkspace.id,
        type: form.type,
        accountId: Number(form.accountId),
        destinationAccountId:
          form.type === "TRANSFER" && form.destinationAccountId
            ? Number(form.destinationAccountId)
            : null,
        categoryId:
          form.type !== "TRANSFER" && form.categoryId ? Number(form.categoryId) : null,
        amount: Number(form.amount),
        description: form.description.trim() || null,
        date: form.date,
      };

      if (editingTx) {
        await transactionApi.update(editingTx.id, payload);
        setSuccess("Transaction updated.");
      } else {
        await transactionApi.create(payload);
        setSuccess("Transaction created.");
      }
      setShowModal(false);
      await loadTransactions(page);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this transaction and reverse its account balance?")) return;
    setError("");
    try {
      await transactionApi.remove(id);
      setSuccess("Transaction deleted.");
      await loadTransactions(page);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCsvFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setPreviewData(null);
  };

  const handlePreviewCsv = async () => {
    setError("");
    try {
      const res = await importApi.preview({
        workspaceId: activeWorkspace.id,
        accountId: Number(importAccountId),
        csvText,
      });
      setPreviewData(res.preview);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCommitCsv = async () => {
    setError("");
    setImporting(true);
    try {
      const res = await importApi.commit({
        workspaceId: activeWorkspace.id,
        accountId: Number(importAccountId),
        csvText,
        skipDuplicates: true,
      });
      setSuccess(
        `Imported ${res.importResult.importedCount} transaction(s). Skipped ${res.importResult.skippedDuplicates} duplicate(s).`
      );
      setShowImport(false);
      setPreviewData(null);
      setCsvText("");
      await loadTransactions(1);
    } catch (err) {
      setError(err.message);
    } finally {
      setImporting(false);
    }
  };

  const filteredCategories = categories.filter((c) => c.type === form.type);

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Transactions</h1>
          <p className="text-sm text-slate-500">
            Track income, expenses, transfers, and CSV bank imports
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowImport(true)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Import CSV
          </button>
          <button
            onClick={openCreateModal}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            + Add Transaction
          </button>
        </div>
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

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder="Search description..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        />
        <select
          value={typeFilter}
          onChange={(e) => {
            setPage(1);
            setTypeFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        >
          <option value="">All Types</option>
          <option value="INCOME">Income</option>
          <option value="EXPENSE">Expense</option>
          <option value="TRANSFER">Transfer</option>
        </select>
        <select
          value={accountFilter}
          onChange={(e) => {
            setPage(1);
            setAccountFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        >
          <option value="">All Accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={startDate}
          onChange={(e) => {
            setPage(1);
            setStartDate(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => {
            setPage(1);
            setEndDate(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading transactions...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No transactions match your filters.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-600">{formatDate(tx.date)}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {tx.description || "-"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {tx.category?.name || (tx.type === "TRANSFER" ? "Transfer" : "Uncategorized")}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {tx.account?.name}
                      {tx.destinationAccount ? ` → ${tx.destinationAccount.name}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          tx.type === "INCOME"
                            ? "bg-emerald-100 text-emerald-700"
                            : tx.type === "EXPENSE"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {tx.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(tx.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openEditModal(tx)}
                        className="mr-3 text-xs font-medium text-blue-600 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(tx.id)}
                        className="text-xs font-medium text-rose-600 hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
          </span>
          <div className="flex gap-2">
            <button
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="mb-4 text-lg font-bold text-slate-900">
              {editingTx ? "Edit Transaction" : "Add Transaction"}
            </h2>
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Type</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value, categoryId: "" })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="EXPENSE">Expense</option>
                  <option value="INCOME">Income</option>
                  <option value="TRANSFER">Transfer</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  {form.type === "TRANSFER" ? "From Account" : "Account"}
                </label>
                <select
                  value={form.accountId}
                  onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                >
                  <option value="">Select account</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatCurrency(a.balance)})
                    </option>
                  ))}
                </select>
              </div>
              {form.type === "TRANSFER" ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    To Account
                  </label>
                  <select
                    value={form.destinationAccountId}
                    onChange={(e) => setForm({ ...form, destinationAccountId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  >
                    <option value="">Select destination</option>
                    {accounts
                      .filter((a) => String(a.id) !== form.accountId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Category</label>
                  <select
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Uncategorized</option>
                    {filteredCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Date</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Description</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional note"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  {editingTx ? "Save Changes" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="mb-2 text-lg font-bold text-slate-900">Import Bank Statement (CSV)</h2>
            <p className="mb-4 text-xs text-slate-500">
              Upload a CSV file with Date, Description, and Amount or Debit/Credit columns.
            </p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Target Account</label>
                <select
                  value={importAccountId}
                  onChange={(e) => setImportAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="text-sm" />
              {csvText && !previewData && (
                <button
                  onClick={handlePreviewCsv}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
                >
                  Preview & Validate CSV
                </button>
              )}

              {previewData && (
                <div className="space-y-3">
                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="rounded bg-slate-100 p-2">
                      Total: <strong>{previewData.summary.totalRows}</strong>
                    </div>
                    <div className="rounded bg-emerald-50 p-2 text-emerald-700">
                      Valid: <strong>{previewData.summary.validRows}</strong>
                    </div>
                    <div className="rounded bg-amber-50 p-2 text-amber-700">
                      Duplicates: <strong>{previewData.summary.duplicateRows}</strong>
                    </div>
                    <div className="rounded bg-rose-50 p-2 text-rose-700">
                      Invalid: <strong>{previewData.summary.invalidRows}</strong>
                    </div>
                  </div>
                  <div className="max-h-56 overflow-y-auto rounded border border-slate-200 text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="p-2">Row</th>
                          <th className="p-2">Description</th>
                          <th className="p-2">Type</th>
                          <th className="p-2">Amount</th>
                          <th className="p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {previewData.rows.slice(0, 20).map((r) => (
                          <tr key={r.rowNumber} className="border-t border-slate-100">
                            <td className="p-2">{r.rowNumber}</td>
                            <td className="p-2">{r.description}</td>
                            <td className="p-2">{r.type || "-"}</td>
                            <td className="p-2">{r.amount ? formatCurrency(r.amount) : "-"}</td>
                            <td className="p-2">
                              {!r.isValid ? (
                                <span className="text-rose-600">{r.errors.join(", ")}</span>
                              ) : r.isDuplicate ? (
                                <span className="text-amber-600">Duplicate</span>
                              ) : (
                                <span className="text-emerald-600">Ready</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  onClick={() => {
                    setShowImport(false);
                    setPreviewData(null);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Close
                </button>
                {previewData && (
                  <button
                    disabled={importing}
                    onClick={handleCommitCsv}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {importing ? "Importing..." : "Commit Valid Rows"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
