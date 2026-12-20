import { useState, useEffect, useMemo } from "react";
import { AlertCircle, Search, UserPlus, Users, X } from "lucide-react";
import { listUsers, createUser, updateUser } from "../api";
import { getUser } from "../auth";
import { parseServerDate } from "../time.js";
import { ago } from "../components/TicketQueue";
import Modal from "../ui/Modal";
import { Avatar, Button, Callout, EmptyState, Field, PageHeader, Skeleton, Switch, cx } from "../ui/primitives";
import { useToast, errorText } from "../ui/toast";
import { CATEGORY, ROLE } from "../ui/tokens";

export default function UsersPage() {
  const me = getUser();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(null);

  useEffect(() => {
    listUsers()
      .then(setUsers)
      .catch(() => setError("Couldn't load the team. Refresh to try again."))
      .finally(() => setLoading(false));
  }, []);

  async function toggleActive(u) {
    setPending(u.id);
    try {
      const updated = await updateUser(u.id, { is_active: !u.is_active });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
      toast(updated.is_active ? `${u.full_name} can sign in again` : `${u.full_name} deactivated`, {
        type: updated.is_active ? "success" : "info",
        description: updated.is_active ? undefined : "They can no longer sign in. Their history stays.",
      });
    } catch (err) {
      toast("Couldn't update the account", { type: "error", description: errorText(err) });
    } finally {
      setPending(null);
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => !q || [u.full_name, u.email, u.role, u.assigned_category].some((v) => v?.toLowerCase().includes(q)));
  }, [users, query]);
  const active = users.filter((u) => u.is_active).length;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Team"
        description={loading ? "People who can sign in to the workspace." : `${users.length} people · ${active} active`}
        actions={<Button variant="primary" icon={UserPlus} onClick={() => setShowModal(true)}>Add teammate</Button>}
      />

      {error && <Callout tone="danger" icon={AlertCircle} className="mb-4">{error}</Callout>}

      <div className="card overflow-hidden animate-fade-up">
        <div className="flex items-center gap-3 border-b hairline px-4 py-3">
          <div className="relative w-72 max-w-full">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" strokeWidth={2.2} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search people" className="search-field h-8 pl-8 pr-8" />
            {query && (
              <button onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2 top-1/2 inline-flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-400 text-white hover:bg-zinc-500">
                <X className="h-2.5 w-2.5" strokeWidth={3} />
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-black/[0.06]">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-40" /><Skeleton className="h-3 w-56" /></div>
                <Skeleton className="h-5 w-16" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState icon={Users} title={query ? "No one matches" : "No teammates yet"}>
            {query ? `Nobody matches "${query}".` : "Add the first teammate to get started."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b hairline text-[12px] text-zinc-500">
                  <th className="px-4 py-2.5 text-left font-medium">Name</th>
                  <th className="px-4 py-2.5 text-left font-medium">Role</th>
                  <th className="px-4 py-2.5 text-left font-medium">Queue</th>
                  <th className="px-4 py-2.5 text-left font-medium">Last sign-in</th>
                  <th className="px-4 py-2.5 text-right font-medium">Active</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((u, i) => {
                  const role = ROLE[u.role] || ROLE.specialist;
                  const cat = CATEGORY[u.assigned_category];
                  const isMe = u.id === me?.id;
                  return (
                    <tr
                      key={u.id}
                      style={{ animationDelay: `${i * 30}ms` }}
                      className={cx("border-b border-black/[0.05] transition-colors last:border-0 hover:bg-black/[0.02] animate-fade-up", !u.is_active && "opacity-60")}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={u.full_name} />
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-medium text-zinc-900">
                              {u.full_name}
                              {isMe && <span className="ml-1.5 rounded-full bg-black/[0.06] px-1.5 py-px text-[11px] font-medium text-zinc-500">You</span>}
                            </p>
                            <p className="truncate text-[12px] text-zinc-500">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-medium", role.chip)}>{role.label}</span>
                      </td>
                      <td className="px-4 py-3">
                        {cat ? (
                          <span className="inline-flex items-center gap-1.5 text-[13px] text-zinc-700">
                            <cat.icon className={cx("h-3.5 w-3.5", cat.tint.icon)} strokeWidth={2.2} />{cat.label}
                          </span>
                        ) : (
                          <span className="text-[13px] text-zinc-400">All queues</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[13px] text-zinc-500" title={u.last_login_at ? parseServerDate(u.last_login_at).toLocaleString() : undefined}>
                        {u.last_login_at ? ago(u.last_login_at) : "Never"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end" title={isMe ? "You can't deactivate yourself" : u.is_active ? "Deactivate" : "Activate"}>
                          <Switch checked={u.is_active} onChange={() => toggleActive(u)} disabled={isMe || pending === u.id} label={`${u.full_name} active`} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <NewUserModal
          onClose={() => setShowModal(false)}
          onCreated={(u) => {
            setUsers((prev) => [...prev, u]);
            setShowModal(false);
            toast(`${u.full_name} added`, { description: "They can sign in with the password you set." });
          }}
        />
      )}
    </div>
  );
}

const ROLE_OPTIONS = [
  { value: "specialist", label: "Specialist", note: "Works one queue" },
  { value: "senior", label: "Senior", note: "Refunds over $200, analytics" },
  { value: "admin", label: "Admin", note: "Everything, plus the team" },
];

function NewUserModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ full_name: "", email: "", password: "", role: "specialist", assigned_category: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const body = { ...form };
      if (!body.assigned_category) delete body.assigned_category;
      const user = await createUser(body);
      onCreated(user);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      onClose={onClose}
      title="Add a teammate"
      description="They sign in with this email and password."
      width="max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="new-user" loading={loading} disabled={loading}>Add teammate</Button>
        </>
      }
    >
      <form id="new-user" onSubmit={handleSubmit} className="space-y-4">
        <Field label="Full name">
          <input required value={form.full_name} onChange={set("full_name")} className="field" placeholder="Aarav Mehta" />
        </Field>
        <Field label="Work email">
          <input type="email" required value={form.email} onChange={set("email")} className="field" placeholder="aarav@company.com" />
        </Field>
        <Field label="Password" hint="At least 6 characters.">
          <input type="password" required minLength={6} value={form.password} onChange={set("password")} className="field" autoComplete="new-password" />
        </Field>
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-zinc-600">Role</span>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Role">
            {ROLE_OPTIONS.map((r) => (
              <button
                key={r.value} type="button" onClick={() => setForm((f) => ({ ...f, role: r.value }))} aria-pressed={form.role === r.value}
                className={cx(
                  "rounded-[12px] px-3 py-2.5 text-left transition-all duration-150",
                  form.role === r.value ? "bg-ios-blue/[0.08] shadow-[0_0_0_2px_#007AFF]" : "bg-white/75 shadow-[0_0_0_0.5px_rgb(0_0_0/0.12)] hover:bg-white",
                )}
              >
                <p className="text-[13px] font-semibold text-zinc-900">{r.label}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{r.note}</p>
              </button>
            ))}
          </div>
        </div>
        <Field label="Queue">
          <select value={form.assigned_category} onChange={set("assigned_category")} className="field">
            <option value="">All queues</option>
            <option value="billing">Billing</option>
            <option value="technical">Technical</option>
            <option value="refund">Refund</option>
          </select>
        </Field>
        {error && <Callout tone="danger" icon={AlertCircle}>{error}</Callout>}
      </form>
    </Modal>
  );
}
