import { useAuth } from "../context/AuthContext";

export default function ProfilePage() {
  const { user, workspaces, activeWorkspace, logout } = useAuth();

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Profile & Settings</h1>
        <p className="text-sm text-slate-500">Manage your MoneyMind-AI account session</p>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-500">Full Name</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{user?.name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Email Address</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{user?.email}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Workspaces</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{workspaces.length}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Active Workspace</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {activeWorkspace?.name} ({activeWorkspace?.type})
            </p>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4">
          <button
            onClick={logout}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
