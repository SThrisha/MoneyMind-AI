import { useEffect, useState } from "react";
import { accountApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency } from "../utils/format";

export default function AccountsPage() {
  const { activeWorkspace } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [name, setName] = useState("");
  const [type, setType] = useState("BANK");
  const [institution, setInstitution] = useState("");
  const [accountNumberLast4, setAccountNumberLast4] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadAccounts = async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    try {
      const res = await accountApi.list(activeWorkspace.id);
      setAccounts(res.accounts || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, [activeWorkspace?.id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      await accountApi.create({
        workspaceId: activeWorkspace.id,
        name: name.trim(),
        type,
        institution: institution.trim() || null,
        accountNumberLast4: accountNumberLast4.trim() || null,
      });
      setName("");
      setInstitution("");
      setAccountNumberLast4("");
      setSuccess("Account created successfully.");
      await loadAccounts();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const totalBalance = accounts.reduce((s, a) => s + Number(a.balance), 0);

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Accounts</h1>
          <p className="text-sm text-slate-500">
            Manage bank accounts, cash, and wallets in {activeWorkspace?.name}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
          <span className="text-xs text-slate-500">Total Balance: </span>
          <span className="text-base font-bold text-slate-900">{formatCurrency(totalBalance)}</span>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-semibold text-slate-900">Add New Account</h2>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Account Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. SBI Savings"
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
              <option value="BANK">Bank Account</option>
              <option value="CASH">Cash</option>
              <option value="WALLET">Digital Wallet</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Institution (Optional)
            </label>
            <input
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="e.g. SBI, Kotak, HDFC"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Last 4 Digits (Optional)
            </label>
            <input
              type="text"
              maxLength={4}
              value={accountNumberLast4}
              onChange={(e) => setAccountNumberLast4(e.target.value)}
              placeholder="1234"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? "Adding..." : "Add Account"}
          </button>
        </form>

        <div className="space-y-3 lg:col-span-2">
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading accounts...
            </div>
          ) : accounts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No accounts found in this workspace. Create your first account on the left.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                        {acc.type}
                      </span>
                      <h3 className="mt-2 text-base font-semibold text-slate-900">{acc.name}</h3>
                      <p className="text-xs text-slate-500">
                        {acc.institution || "No institution"}
                        {acc.accountNumberLast4 ? ` • •••• ${acc.accountNumberLast4}` : ""}
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-xl font-bold text-slate-900">
                    {formatCurrency(acc.balance, acc.currency)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
