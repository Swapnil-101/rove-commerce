"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Paperclip, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useList, useSave } from "@/lib/hooks";
import { Customer, Page, Ticket, label, time } from "@/lib/types";
import { useUser } from "./providers";
import {
  Badge,
  ErrorBox,
  Field,
  FilterBar,
  Heading,
  Loading,
  Modal,
  Pagination,
  Submit,
  Table,
} from "./ui";
function Sla({ ticket }: { ticket: Ticket }) {
  const overdue =
    new Date(ticket.slaDueAt) < new Date() && ticket.status !== "RESOLVED";
  return (
    <span className={overdue ? "sla-overdue" : "sla-safe"}>
      {ticket.status === "RESOLVED"
        ? "Resolved"
        : overdue
          ? "Overdue · "
          : "Due "}
      {ticket.status !== "RESOLVED" && time(ticket.slaDueAt)}
    </span>
  );
}
export function Support() {
  const list = useList<Ticket>("support");
  const { data: user } = useUser();
  const writable = ["ADMIN", "OPERATIONS", "SUPPORT"].includes(
    user?.role || "",
  );
  const [create, setCreate] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <Heading
        title="Customer support"
        description="Help every customer, with clear priorities and response deadlines."
        action={
          writable && (
            <button className="button" onClick={() => setCreate(true)}>
              <Plus size={16} />
              New ticket
            </button>
          )
        }
      />
      <section className="panel">
        <FilterBar
          search={list.q}
          onSearch={list.setQ}
          status={list.status}
          onStatus={list.setStatus}
          statuses={["OPEN", "IN_PROGRESS", "RESOLVED"]}
        />
        {list.isPending ? (
          <Loading />
        ) : list.error ? (
          <ErrorBox error={list.error} />
        ) : (
          list.data && (
            <>
              <Table
                items={list.data.items}
                onRow={(t) => setSelected(t.id)}
                columns={[
                  {
                    label: "Ticket",
                    render: (t) => (
                      <div className="cell-stack">
                        <strong>{t.subject}</strong>
                        <small>
                          {t.number} · {t._count?.attachments || 0} attachments
                        </small>
                      </div>
                    ),
                  },
                  { label: "Customer", render: (t) => t.customer.name },
                  {
                    label: "Priority",
                    render: (t) => <Badge value={t.priority} />,
                  },
                  {
                    label: "Status",
                    render: (t) => <Badge value={t.status} />,
                  },
                  { label: "SLA deadline", render: (t) => <Sla ticket={t} /> },
                ]}
              />
              <Pagination data={list.data} onPage={list.setPage} />
            </>
          )
        )}
      </section>
      {create && <CreateTicket onClose={() => setCreate(false)} />}
      {selected && (
        <TicketDetail
          id={selected}
          writable={writable}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
function CreateTicket({ onClose }: { onClose: () => void }) {
  const { data: customers } = useQuery({
    queryKey: ["customers", "options"],
    queryFn: () => api<Page<Customer>>("/customers?limit=100"),
  });
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [customer, setCustomer] = useState("");
  const [priority, setPriority] = useState("NORMAL");
  const save = useSave(
    () =>
      api("/support", {
        method: "POST",
        body: JSON.stringify({
          subject,
          description,
          customerId: customer || customers?.items[0]?.id,
          priority,
        }),
      }),
    "Support ticket created",
    onClose,
  );
  return (
    <Modal title="Open a support ticket" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined);
        }}
      >
        {save.error && <ErrorBox error={save.error} />}
        <Field label="Subject">
          <input
            required
            minLength={5}
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </Field>
        <Field label="Customer">
          <select
            required
            value={customer || customers?.items[0]?.id || ""}
            onChange={(e) => setCustomer(e.target.value)}
          >
            {customers?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.email}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Priority"
          hint="Response deadlines: urgent 2h, high 8h, normal 24h, low 72h. Measured as elapsed hours."
        >
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            {["LOW", "NORMAL", "HIGH", "URGENT"].map((p) => (
              <option key={p} value={p}>
                {label(p)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Description">
          <textarea
            required
            minLength={10}
            maxLength={10000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <div className="form-actions">
          <Submit pending={save.isPending}>Create ticket</Submit>
        </div>
      </form>
    </Modal>
  );
}
function TicketDetail({
  id,
  writable,
  onClose,
}: {
  id: string;
  writable: boolean;
  onClose: () => void;
}) {
  const { data, error, isPending } = useQuery({
    queryKey: ["support", "detail", id],
    queryFn: () => api<Ticket>("/support/" + id),
  });
  const [status, setStatus] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const update = useSave(
    () =>
      api("/support/" + id, {
        method: "PATCH",
        body: JSON.stringify({ status: status || data?.status }),
      }),
    "Ticket updated",
  );
  const attach = useSave(
    () => {
      const form = new FormData();
      if (file) form.append("file", file);
      return api("/support/" + id + "/attachments", {
        method: "POST",
        body: form,
      });
    },
    "Attachment uploaded",
    () => setFile(null),
  );
  return (
    <Modal title={data?.number || "Support ticket"} onClose={onClose} wide>
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} />
      ) : (
        data && (
          <>
            <div className="item-row">
              <Badge value={data.status} />
              <Badge value={data.priority} />
              <Sla ticket={data} />
            </div>
            <h2 style={{ marginTop: 20 }}>{data.subject}</h2>
            <p
              className="detail-description"
              style={{ whiteSpace: "pre-wrap" }}
            >
              {data.description}
            </p>
            <div className="detail-grid">
              <div>
                <span>Customer</span>
                <strong>{data.customer.name}</strong>
                <p className="muted">{data.customer.email}</p>
              </div>
              <div>
                <span>Opened</span>
                <strong>{time(data.createdAt)}</strong>
              </div>
            </div>
            {writable && (
              <form
                className="detail-section"
                onSubmit={(e) => {
                  e.preventDefault();
                  update.mutate(undefined);
                }}
              >
                <div className="inline-form">
                  <Field label="Ticket status">
                    <select
                      value={status || data.status}
                      onChange={(e) => setStatus(e.target.value)}
                    >
                      {["OPEN", "IN_PROGRESS", "RESOLVED"].map((s) => (
                        <option key={s} value={s}>
                          {label(s)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Submit pending={update.isPending}>Update status</Submit>
                </div>
                {update.error && <ErrorBox error={update.error} />}
              </form>
            )}
            <div className="detail-section">
              <h3>Attachments</h3>
              {data.attachments?.length ? (
                <div className="item-list">
                  {data.attachments.map((a) => (
                    <div className="item-row" key={a.id}>
                      <Paperclip size={16} />
                      <a
                        className="text-link"
                        href={"/api/support/attachments/" + a.id}
                        download
                      >
                        {a.filename}
                      </a>
                      <small className="muted">
                        {Math.ceil(a.size / 1024)} KB
                      </small>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">No files attached yet.</p>
              )}
              {writable && (
                <form
                  style={{ marginTop: 18 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    attach.mutate(undefined);
                  }}
                >
                  <Field
                    label="Attach a file"
                    hint="PNG, JPEG or PDF. Maximum 5 MB. Files are downloaded, never displayed inline."
                  >
                    <input
                      key={file ? "selected" : "empty"}
                      type="file"
                      accept="image/png,image/jpeg,application/pdf"
                      required
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                    />
                  </Field>
                  {attach.error && <ErrorBox error={attach.error} />}
                  <Submit pending={attach.isPending}>Upload attachment</Submit>
                </form>
              )}
            </div>
          </>
        )
      )}
    </Modal>
  );
}
