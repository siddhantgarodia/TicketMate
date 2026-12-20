import { useState } from "react";
import { AlertCircle, MessageSquarePlus, Send } from "lucide-react";
import { createTicket } from "../api";
import Modal from "../ui/Modal";
import { Button, Callout, Field, cx } from "../ui/primitives";
import { PRIORITY } from "../ui/tokens";
import { errorText } from "../ui/toast";

const MIN = 10;
const MAX = 5000;

export default function NewTicketModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ customer_name: "", customer_email: "", subject: "", message: "", priority: "medium" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));
  const len = form.message.trim().length;

  async function handleSubmit(e) {
    e?.preventDefault();
    setError("");
    setLoading(true);
    try {
      const ticket = await createTicket(form);
      onCreated(ticket);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      onClose={onClose}
      icon={MessageSquarePlus}
      title="New ticket"
      description="Log a customer message. The AI triages it and drafts a reply for review."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="dark" icon={Send} type="submit" form="new-ticket" loading={loading} disabled={loading || len < MIN}>
            Create ticket
          </Button>
        </>
      }
    >
      <form id="new-ticket" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Customer name">
            <input required value={form.customer_name} onChange={set("customer_name")} className="field" placeholder="Priya Sharma" maxLength={100} />
          </Field>
          <Field label="Customer email">
            <input type="email" required value={form.customer_email} onChange={set("customer_email")} className="field" placeholder="priya@example.com" />
          </Field>
        </div>

        <Field label="Subject">
          <input required value={form.subject} onChange={set("subject")} className="field" placeholder="Charged twice this month" maxLength={200} />
        </Field>

        <div>
          <div className="mb-1.5 flex items-baseline justify-between">
            <label htmlFor="nt-message" className="text-xs font-medium text-zinc-700">Message</label>
            <span className={cx("tabular text-2xs transition-colors", len > 0 && len < MIN ? "text-amber-600" : "text-zinc-400")}>
              {len < MIN && len > 0 ? `${MIN - len} more characters` : `${form.message.length} / ${MAX}`}
            </span>
          </div>
          <textarea
            id="nt-message" required rows={5} maxLength={MAX} value={form.message} onChange={set("message")}
            onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && len >= MIN && handleSubmit()}
            className="field resize-none leading-relaxed"
            placeholder="Paste the customer's message as they wrote it."
          />
        </div>

        <div>
          <span id="nt-priority" className="mb-1.5 block text-xs font-medium text-zinc-700">Priority</span>
          <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="nt-priority">
            {["low", "medium", "high"].map((p) => {
              const meta = PRIORITY[p];
              const active = form.priority === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, priority: p }))}
                  aria-pressed={active}
                  className={cx(
                    "flex h-9 items-center justify-center gap-2 rounded-lg text-[13px] font-medium ring-1 ring-inset transition-all duration-150",
                    active ? "bg-zinc-900 text-white ring-zinc-900 shadow-xs" : "bg-white text-zinc-600 ring-zinc-200 hover:ring-zinc-300 hover:text-zinc-900",
                  )}
                >
                  <span className={cx("h-1.5 w-1.5 rounded-full", meta.dot)} />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && <Callout tone="danger" icon={AlertCircle}>{error}</Callout>}
      </form>
    </Modal>
  );
}
