import { useDepartments, useDashboard, useDirectory } from "../lib/workforce";
import type { AttendanceMark, AttendanceBatch } from "../lib/mutation-types";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Download, Building2 } from "lucide-react";
import { useAccount } from "../lib/session";
import { csv, useResource, useWrite } from "../lib/api";
import type {
  CalendarDay,
  Dept,
  EventRow,
  RegisterRow,
  RequestRow,
} from "../lib/types";
import {
  Badge,
  Button,
  Empty,
  ErrorBox,
  Heading,
  Load,
  Modal,
  Table,
} from "../ui";
function DepartmentFilter({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const q = useDepartments();
  return (
    <label>
      Department
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">All departments</option>
        {q.data?.map((d) => (
          <option value={d._id} key={d._id}>
            {d.name}
          </option>
        ))}
      </select>
      <ErrorBox error={q.error} />
    </label>
  );
}
const calendarKey: Record<string, string> = {
  Present: "P",
  Absent: "A",
  Leave: "L",
  Unmarked: "U",
  "Outside employment": "–",
};
export function Calendar({ employee }: { employee: string }) {
  const user = useAccount(),
    [month, setMonth] = useState(user.today.slice(0, 7)),
    query = useResource<CalendarDay[]>("/calendar", { employee, month });
  return (
    <article className="card">
      <div className="panelTitle">
        <h2>Monthly attendance</h2>
        <input
          type="month"
          aria-label="Calendar month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </div>
      <Load query={query}>
        {(days) => (
          <div className="calendar">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <b key={d}>{d}</b>
            ))}
            {Array.from(
              { length: new Date(month + "-01T00:00:00Z").getUTCDay() },
              (_, i) => (
                <div key={i} />
              ),
            )}
            {days.map((d) => (
              <div
                className="day"
                key={d.date}
                title={[d.date, d.status, d.checkIn, d.checkOut]
                  .filter(Boolean)
                  .join(" · ")}
              >
                <strong>{Number(d.date.slice(-2))}</strong>
                <span className="calendar-status">
                  <Badge value={d.status} />
                </span>
                <span className="calendar-short" aria-label={d.status}>
                  {calendarKey[d.status]}
                </span>
              </div>
            ))}
          </div>
        )}
      </Load>
      <div className="calendar-key">
        {Object.entries(calendarKey).map(([label, short]) => (
          <span key={label}>
            <b>{short}</b> {label}
          </span>
        ))}
      </div>
    </article>
  );
}
function MarkDialog({
  rows,
  date,
  close,
}: {
  rows: RegisterRow[];
  date: string;
  close: () => void;
}) {
  const [status, setStatus] = useState(
      rows.length === 1 && rows[0].status === "Absent" ? "Absent" : "Present",
    ),
    save = useWrite(close);
  return (
    <Modal
      open
      close={close}
      title={rows.length === 1 ? "Mark attendance" : "Mark selected employees"}
    >
      <p>
        {date} ·{" "}
        {rows.length === 1 ? rows[0].fullName : rows.length + " employees"}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const marks: AttendanceMark[] = rows.map((r) => ({
            employee: r.employee,
            status,
            checkIn:
              status === "Present"
                ? String(f.get("checkIn") || "") || undefined
                : undefined,
            checkOut:
              status === "Present"
                ? String(f.get("checkOut") || "") || undefined
                : undefined,
            reason: String(f.get("reason") || "") || undefined,
          }));
          save.mutate({
            path: "/attendance",
            body: { date, rows: marks } satisfies AttendanceBatch,
          });
        }}
      >
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option>Present</option>
            <option>Absent</option>
            {rows.every((r) => r.status !== "Unmarked") && (
              <option>Unmarked</option>
            )}
          </select>
        </label>
        {status === "Present" && (
          <div className="formGrid">
            <label>
              Check in
              <input
                type="time"
                name="checkIn"
                defaultValue={rows.length === 1 ? rows[0].checkIn : ""}
              />
            </label>
            <label>
              Check out
              <input
                type="time"
                name="checkOut"
                defaultValue={rows.length === 1 ? rows[0].checkOut : ""}
              />
            </label>
          </div>
        )}
        {rows.some((r) => r.status !== "Unmarked") && (
          <label>
            Correction reason
            <textarea name="reason" required minLength={3} maxLength={250} />
          </label>
        )}
        <ErrorBox error={save.error} />
        <Button disabled={save.isPending} className="primary">
          Save attendance
        </Button>
      </form>
    </Modal>
  );
}
export function Attendance() {
  const user = useAccount(),
    manager = user.role !== "employee",
    [date, setDate] = useState(user.today),
    [department, setDepartment] = useState(""),
    [ids, setIds] = useState<string[]>([]),
    [mark, setMark] = useState<RegisterRow[]>([]);
  const q = useResource<RegisterRow[]>("/attendance", {
    date,
    department: department || undefined,
  });
  return (
    <>
      <Heading
        title={manager ? "Attendance register" : "My attendance"}
        sub="Daily attendance, check-in times and approved time away."
      />
      <article className="card flush">
        <div className="toolbar">
          <label>
            Register date
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setIds([]);
              }}
            />
          </label>
          {manager && (
            <DepartmentFilter
              value={department}
              change={(v) => {
                setDepartment(v);
                setIds([]);
              }}
            />
          )}
        </div>
        <Load query={q}>
          {(rows) => (
            <>
              <div className="toolbar">
                {manager && (
                  <Button
                    disabled={!ids.length || date > user.today}
                    onClick={() =>
                      setMark(rows.filter((r) => ids.includes(r.employee)))
                    }
                  >
                    Mark selected ({ids.length})
                  </Button>
                )}
                <Button
                  onClick={() =>
                    csv(
                      "register-" + date,
                      [
                        "Date",
                        "Employee code",
                        "Name",
                        "Department",
                        "Status",
                        "Check in",
                        "Check out",
                      ],
                      rows.map((r) => [
                        date,
                        r.employeeCode,
                        r.fullName,
                        r.department,
                        r.status,
                        r.checkIn,
                        r.checkOut,
                      ]),
                    )
                  }
                >
                  <Download size={14} /> Export CSV
                </Button>
              </div>
              <Table
                rows={rows}
                columns={[
                  ...(manager
                    ? [
                        {
                          id: "select",
                          header: () => (
                            <input
                              type="checkbox"
                              aria-label="Select all eligible employees"
                              checked={
                                rows.some((r) => r.status !== "Leave") &&
                                rows
                                  .filter((r) => r.status !== "Leave")
                                  .every((r) => ids.includes(r.employee))
                              }
                              onChange={(e) =>
                                setIds(
                                  e.target.checked
                                    ? rows
                                        .filter((r) => r.status !== "Leave")
                                        .map((r) => r.employee)
                                        .slice(0, 200)
                                    : [],
                                )
                              }
                            />
                          ),
                          cell: ({
                            row: { original: r },
                          }: {
                            row: { original: RegisterRow };
                          }) => (
                            <input
                              type="checkbox"
                              aria-label={"Select " + r.fullName}
                              disabled={r.status === "Leave"}
                              checked={ids.includes(r.employee)}
                              onChange={(e) =>
                                setIds(
                                  e.target.checked
                                    ? [...ids, r.employee].slice(0, 200)
                                    : ids.filter((i) => i !== r.employee),
                                )
                              }
                            />
                          ),
                        },
                      ]
                    : []),
                  {
                    accessorKey: "fullName",
                    header: "Employee",
                    cell: ({ row }) => (
                      <Link to={"/app/employees/" + row.original.employee}>
                        {row.original.fullName}
                      </Link>
                    ),
                  },
                  { accessorKey: "department", header: "Department" },
                  {
                    accessorKey: "status",
                    header: "Status",
                    cell: ({ row }) => <Badge value={row.original.status} />,
                  },
                  { accessorKey: "checkIn", header: "Check in" },
                  { accessorKey: "checkOut", header: "Check out" },
                  {
                    id: "action",
                    header: "",
                    cell: ({ row }) =>
                      manager &&
                      row.original.status !== "Leave" &&
                      date <= user.today && (
                        <button
                          className="textButton"
                          onClick={() => setMark([row.original])}
                        >
                          {row.original.status === "Unmarked"
                            ? "Mark"
                            : "Correct"}
                        </button>
                      ),
                  },
                ]}
              />
            </>
          )}
        </Load>
      </article>
      {user.employee && <Calendar employee={user.employee} />}
      {!!mark.length && (
        <MarkDialog
          rows={mark}
          date={date}
          close={() => {
            setMark([]);
            setIds([]);
          }}
        />
      )}
    </>
  );
}
export function Leaves({ employee }: { employee?: string }) {
  const user = useAccount(),
    manager = user.role !== "employee",
    [department, setDepartment] = useState(""),
    [status, setStatus] = useState(""),
    [apply, setApply] = useState(false);
  const [decision, setDecision] = useState<{
      row: RequestRow;
      status: string;
    } | null>(null),
    [year, setYear] = useState(user.today.slice(0, 4));
  const q = useResource<RequestRow[]>("/leaves", {
      employee,
      department: department || undefined,
      status: status || undefined,
    }),
    balance = useResource<Record<string, number>>(
      "/balances",
      { employee: employee || user.employee || undefined, year },
      !!(employee || user.employee),
    );
  const save = useWrite(() => {
    setApply(false);
    setDecision(null);
  });
  return (
    <>
      {!employee && (
        <Heading
          title={manager ? "Leave requests" : "My leave"}
          sub="Review time away, available balances and request history."
          action={
            user.employee && (
              <Button className="primary" onClick={() => setApply(true)}>
                <Plus size={15} /> Request leave
              </Button>
            )
          }
        />
      )}
      {(employee || user.employee) && (
        <article className="card">
          <div className="panelTitle">
            <h2>{employee ? "Leave balances" : "My balances"}</h2>
            <input
              className="year"
              aria-label="Balance year"
              type="number"
              min="1900"
              max="9999"
              value={year}
              onChange={(e) => setYear(e.target.value)}
            />
          </div>
          <Load query={balance}>
            {(balances) => (
              <div className="balanceGrid">
                {Object.entries(balances).map(([k, v]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <strong>
                      {v} <small>days</small>
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </Load>
        </article>
      )}
      <article className="card flush">
        <div className="toolbar">
          {manager && !employee && (
            <DepartmentFilter value={department} change={setDepartment} />
          )}
          <label>
            Request status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {["Pending", "Approved", "Rejected", "Cancelled"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <Load query={q}>
          {(rows) => (
            <Table
              sort
              rows={rows}
              columns={[
                { accessorKey: "employee.fullName", header: "Employee" },
                { accessorKey: "leaveType", header: "Type" },
                { accessorKey: "fromDate", header: "From" },
                { accessorKey: "toDate", header: "To" },
                { accessorKey: "reason", header: "Request reason" },
                {
                  accessorKey: "status",
                  header: "Status",
                  cell: ({ row }) => (
                    <>
                      <Badge value={row.original.status} />
                      <small>{row.original.decisionReason}</small>
                    </>
                  ),
                },
                {
                  id: "decision",
                  header: "Actions",
                  cell: ({ row: { original: r } }) => (
                    <div className="row">
                      {(r.employee._id === user.employee &&
                      ["Pending", "Approved"].includes(r.status)
                        ? ["Cancelled"]
                        : manager &&
                            r.employee._id !== user.employee &&
                            r.status === "Pending"
                          ? ["Approved", "Rejected"]
                          : []
                      ).map((s) => (
                        <button
                          key={s}
                          className="textButton"
                          onClick={() => setDecision({ row: r, status: s })}
                        >
                          {
                            {
                              Approved: "Approve",
                              Rejected: "Reject",
                              Cancelled: "Cancel",
                            }[s]
                          }
                        </button>
                      ))}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Load>
      </article>
      <Modal
        open={apply}
        close={() => setApply(false)}
        title="Request time away"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({
              path: "/leaves",
              body: Object.fromEntries(new FormData(e.currentTarget)),
            });
          }}
        >
          <label>
            Leave type
            <select name="leaveType">
              <option>Annual</option>
              <option>Casual</option>
              <option>Sick</option>
            </select>
          </label>
          <div className="formGrid">
            <label>
              From
              <input type="date" name="fromDate" required />
            </label>
            <label>
              To
              <input type="date" name="toDate" required />
            </label>
          </div>
          <label>
            Reason
            <textarea name="reason" required minLength={3} maxLength={500} />
          </label>
          <ErrorBox error={save.error} />
          <Button className="primary" disabled={save.isPending}>
            Submit request
          </Button>
        </form>
      </Modal>
      <Modal
        open={!!decision}
        close={() => setDecision(null)}
        title="Confirm leave decision"
      >
        {decision && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const reason =
                new FormData(e.currentTarget).get("reason") || undefined;
              save.mutate({
                path: "/leaves/" + decision.row._id,
                method: "patch",
                body: { status: decision.status, reason },
              });
            }}
          >
            <p>
              {decision.row.employee.fullName} · {decision.row.fromDate} to{" "}
              {decision.row.toDate}
            </p>
            <p>
              New status <Badge value={decision.status} />
            </p>
            {decision.status === "Rejected" && (
              <label>
                Rejection reason
                <textarea
                  name="reason"
                  required
                  minLength={3}
                  maxLength={250}
                />
              </label>
            )}
            <ErrorBox error={save.error} />
            <Button disabled={save.isPending} className="primary">
              Confirm decision
            </Button>
          </form>
        )}
      </Modal>
    </>
  );
}
export function Departments() {
  const user = useAccount(),
    q = useDepartments(),
    stats = useDashboard();
  const [edit, setEdit] = useState<Partial<Dept> | null>(null),
    [del, setDel] = useState<Dept | null>(null),
    [search, setSearch] = useState("");
  const employees = useDirectory(
      { search, status: "Active", limit: 100 },
      !!edit,
    ),
    save = useWrite(() => {
      setEdit(null);
      setDel(null);
    });
  return (
    <>
      <Heading
        title="Departments"
        sub="Team ownership, headcount and daily attendance."
        action={
          user.role === "admin" && (
            <Button className="primary" onClick={() => setEdit({})}>
              <Plus size={16} /> Add department
            </Button>
          )
        }
      />
      <Load query={q}>
        {(depts) =>
          depts.length ? (
            <div className="deptGrid">
              {depts.map((d) => {
                const s = stats.data?.departments.find(
                  (s) => s.name === d.name,
                );
                return (
                  <article className="card" key={d._id}>
                    <div className="panelTitle">
                      <span className="metricIcon">
                        <Building2 size={19} />
                      </span>
                      {user.role === "admin" && (
                        <button
                          className="textButton"
                          onClick={() => setEdit(d)}
                        >
                          Edit
                        </button>
                      )}
                    </div>
                    <h2>{d.name}</h2>
                    {d.manager && (
                      <Link to={"/app/employees/" + d.manager}>
                        View manager ↗
                      </Link>
                    )}
                    <p>
                      {s?.Active ?? "…"} employees · {s?.Present ?? "…"} present
                      today
                    </p>
                    {user.role === "admin" && (
                      <button className="textButton" onClick={() => setDel(d)}>
                        Remove
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty>No departments yet</Empty>
          )
        }
      </Load>
      <ErrorBox error={stats.error} />
      <Modal
        open={!!edit}
        close={() => setEdit(null)}
        title={edit?._id ? "Edit department" : "Add department"}
      >
        {edit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              save.mutate({
                path: "/departments" + (edit._id ? "/" + edit._id : ""),
                method: edit._id ? "put" : "post",
                body: {
                  name: f.get("name"),
                  manager: f.get("manager") || null,
                },
              });
            }}
          >
            <label>
              Department name
              <input
                name="name"
                defaultValue={edit.name}
                required
                maxLength={100}
              />
            </label>
            <label>
              Find manager
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <label>
              Department manager
              <select name="manager" defaultValue={edit.manager || ""}>
                <option value="">Unassigned</option>
                {edit.manager &&
                  !employees.data?.items.some(
                    (p) => p._id === edit.manager,
                  ) && <option value={edit.manager}>Current manager</option>}
                {employees.data?.items.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
            </label>
            <ErrorBox error={save.error || employees.error} />
            <Button className="primary" disabled={save.isPending}>
              Save department
            </Button>
          </form>
        )}
      </Modal>
      <Modal open={!!del} close={() => setDel(null)} title="Remove department?">
        <p>
          Remove {del?.name} from the organization. Only empty departments can
          be removed.
        </p>
        <ErrorBox error={save.error} />
        <Button
          disabled={save.isPending}
          onClick={() =>
            del &&
            save.mutate({ path: "/departments/" + del._id, method: "delete" })
          }
        >
          Confirm removal
        </Button>
      </Modal>
    </>
  );
}
export function Activity({ employee }: { employee?: string }) {
  const q = useResource<EventRow[]>("/activity", { employee });
  return (
    <>
      {!employee && (
        <Heading
          title="Activity log"
          sub="Recent changes to workforce records and approvals."
        />
      )}
      <article className="card flush">
        <Load query={q}>
          {(rows) => (
            <Table
              sort
              rows={rows}
              columns={[
                {
                  accessorKey: "createdAt",
                  header: "Time",
                  cell: ({ row }) =>
                    new Date(row.original.createdAt).toLocaleString(),
                },
                { accessorKey: "actor", header: "Actor" },
                { accessorKey: "action", header: "Action" },
                { accessorKey: "detail", header: "Details" },
              ]}
            />
          )}
        </Load>
      </article>
    </>
  );
}
