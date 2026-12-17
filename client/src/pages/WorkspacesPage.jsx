import { useEffect, useState } from "react";
import { workspaceApi } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function WorkspacesPage() {
  const { workspaces, activeWorkspace, setActiveWorkspace, loadWorkspaces } = useAuth();
  const [newName, setNewName] = useState("");
  const [members, setMembers] = useState([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("MEMBER");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadMembers = async () => {
    if (!activeWorkspace?.id) return;
    try {
      const res = await workspaceApi.members(activeWorkspace.id);
      setMembers(res.members || []);
    } catch {
      setMembers([]);
    }
  };

  useEffect(() => {
    loadMembers();
  }, [activeWorkspace?.id]);

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      const res = await workspaceApi.create(newName.trim());
      setNewName("");
      await loadWorkspaces();
      if (res.workspace) setActiveWorkspace(res.workspace);
      setSuccess("Shared workspace created.");
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await workspaceApi.addMember(activeWorkspace.id, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteEmail("");
      setSuccess("Member added to workspace.");
      await loadMembers();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Workspaces & Members</h1>
        <p className="text-sm text-slate-500">
          Switch between personal and shared workspaces or invite household/team members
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Your Workspaces</h2>
          <div className="space-y-2">
            {workspaces.map((ws) => (
              <div
                key={ws.id}
                className={`flex items-center justify-between rounded-lg border p-3 ${
                  activeWorkspace?.id === ws.id
                    ? "border-emerald-500 bg-emerald-50"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{ws.name}</p>
                  <p className="text-xs text-slate-500">{ws.type}</p>
                </div>
                <button
                  onClick={() => setActiveWorkspace(ws)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    activeWorkspace?.id === ws.id
                      ? "bg-emerald-600 text-white"
                      : "border border-slate-300 bg-white text-slate-700"
                  }`}
                >
                  {activeWorkspace?.id === ws.id ? "Active" : "Switch"}
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateWorkspace} className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-800">Create Shared Workspace</h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Family Budget"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                Create
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Members of {activeWorkspace?.name}
          </h2>
          <div className="space-y-2">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-800">{m.user?.name || `User #${m.userId}`}</p>
                  <p className="text-xs text-slate-500">{m.user?.email}</p>
                </div>
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {m.role}
                </span>
              </div>
            ))}
          </div>

          {activeWorkspace?.type === "SHARED" && (
            <form onSubmit={handleAddMember} className="space-y-3 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold text-slate-800">Add Member by Email</h3>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="member@example.com"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="MEMBER">Member</option>
                  <option value="ADMIN">Admin</option>
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                >
                  Add
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
