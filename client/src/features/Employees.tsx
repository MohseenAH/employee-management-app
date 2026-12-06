import { useDirectory, useDepartments, fetchDirectory } from "../lib/workforce";
import type { EmployeeInput } from "../lib/mutation-types";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Search, Download, Pencil } from "lucide-react";
import { useAccount } from "../lib/session";
import { useResource, useWrite, csv } from "../lib/api";
import type { Person } from "../lib/types";
import {
  Avatar,
  Badge,
  Button,
  ErrorBox,
  Heading,
  Load,
  Modal,
  Table,
} from "../ui";
import { Calendar, Leaves, Activity } from "./Operations";
const formSchema = z.object({
  fullName: z.string().trim().min(1),
  employeeCode: z.string().regex(/^[A-Z0-9-]{2,24}$/),
  email: z.email(),
  phone: z.string(),
  designation: z.string().min(1),
  joiningDate: z.iso.date(),
  department: z.string().min(1),
  manager: z.string(),
  salary: z
    .string()
    .refine((s) => s === "" || (Number.isFinite(Number(s)) && Number(s) >= 0)),
});
function Editor({ person, close }: { person?: Person; close: () => void }) {
  const user = useAccount(),
    departments = useDepartments();
  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: person?.fullName || "",
      employeeCode: person?.employeeCode || "",
      email: person?.email || "",
      phone: person?.phone || "",
      designation: person?.designation || "",
      joiningDate: person?.joiningDate || user.today,
      department: person?.department?._id || "",
      manager: person?.manager?._id || "",
      salary: String(person?.salary ?? ""),
    },
  });
  const [search, setSearch] = useState(""),
    managers = useDirectory({
      search,
      status: "Active",
      limit: 50,
    });
  const save = useWrite(close);
  return (
    <Modal open close={close} title={person ? "Edit employee" : "Add employee"}>
      <form
        onSubmit={form.handleSubmit((v) =>
          save.mutate({
            path: "/employees" + (person ? "/" + person._id : ""),
            method: person ? "put" : "post",
            body: {
              ...v,
              manager: v.manager || null,
              salary:
                user.role === "admin" && v.salary !== ""
                  ? Number(v.salary)
                  : undefined,
            } satisfies EmployeeInput,
          }),
        )}
      >
        <div className="formGrid">
          {(
            [
              ["fullName", "Full name", "text"],
              ["employeeCode", "Employee code", "text"],
              ["email", "Work email", "email"],
              ["phone", "Phone", "tel"],
              ["designation", "Designation", "text"],
              ["joiningDate", "Joining date", "date"],
            ] as const
          ).map(([key, label, type]) => (
            <label key={key}>
              {label}
              <input type={type} {...form.register(key)} />
            </label>
          ))}
          <label>
            Department
            <select {...form.register("department")}>
              <option value="">Select department</option>
              {departments.data?.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          {user.role === "admin" && (
            <label>
              Annual salary
              <input
                type="number"
                min="0"
                step="0.01"
                {...form.register("salary")}
              />
            </label>
          )}
          <label>
            Find manager
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label>
            Reporting manager
            <select {...form.register("manager")}>
              <option value="">None</option>
              {person?.manager &&
                !managers.data?.items.some(
                  (p) => p._id === person.manager?._id,
                ) && (
                  <option value={person.manager._id}>
                    {person.manager.fullName}
                  </option>
                )}
              {managers.data?.items
                .filter((p) => p._id !== person?._id)
                .map((p) => (
                  <option value={p._id} key={p._id}>
                    {p.fullName}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <ErrorBox error={departments.error || managers.error || save.error} />
        {Object.entries(form.formState.errors).map(([k, e]) => (
          <small role="alert" key={k}>
            {k} · {e.message}
          </small>
        ))}
        <Button className="primary" disabled={save.isPending}>
          Save employee
        </Button>
      </form>
    </Modal>
  );
}
export function Employees() {
  const [params, setParams] = useSearchParams(),
    q = params.get("q") || "";
  const [department, setDepartment] = useState(""),
    [status, setStatus] = useState("Active"),
    [sort, setSort] = useState("fullName"),
    [order, setOrder] = useState("asc"),
    [page, setPage] = useState(1),
    [edit, setEdit] = useState(false),
    [error, setError] = useState<unknown>(null);
  const filters = {
    search: q,
    department: department || undefined,
    status: status || undefined,
    sort,
    order,
  };
  const dir = useDirectory({
      ...filters,
      page,
      limit: 15,
    }),
    deps = useDepartments();
  function sortBy(key: string) {
    setSort(key);
    setOrder(sort === key && order === "asc" ? "desc" : "asc");
    setPage(1);
  }
  async function exportAll() {
    try {
      const all: Person[] = [];
      let page = 1;
      while (true) {
        const data = await fetchDirectory({
          ...filters,
          page: page++,
          limit: 200,
        });
        all.push(...data.items);
        if (all.length >= data.total || !data.items.length) break;
      }
      csv(
        "employees",
        ["Code", "Name", "Email", "Department", "Designation", "Status"],
        all.map((p) => [
          p.employeeCode,
          p.fullName,
          p.email,
          p.department?.name,
          p.designation,
          p.status,
        ]),
      );
    } catch (e) {
      setError(e);
    }
  }
  return (
    <>
      <Heading
        title="Employee directory"
        sub="Find and manage the people in your organization."
        action={
          <Button className="primary" onClick={() => setEdit(true)}>
            <Plus size={16} /> Add employee
          </Button>
        }
      />
      <article className="card flush">
        <div className="toolbar">
          <label className="search">
            <Search size={16} />
            <input
              aria-label="Search directory"
              placeholder="Search employees…"
              value={q}
              onChange={(e) => {
                setParams({ q: e.target.value });
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Department filter"
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All departments</option>
            {deps.data?.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Status filter"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option>Active</option>
            <option>Archived</option>
          </select>
          <Button onClick={exportAll}>
            <Download size={15} /> CSV
          </Button>
        </div>
        <ErrorBox error={error || deps.error} />
        <Load query={dir}>
          {(d) => (
            <>
              <Table
                rows={d.items}
                columns={[
                  {
                    id: "name",
                    header: () => (
                      <button onClick={() => sortBy("fullName")}>
                        Employee ↕
                      </button>
                    ),
                    cell: ({ row: { original: p } }) => (
                      <Link
                        className="personCell"
                        to={"/app/employees/" + p._id}
                      >
                        <Avatar name={p.fullName} />
                        <div>
                          <b>{p.fullName}</b>
                          <small>{p.email}</small>
                        </div>
                      </Link>
                    ),
                  },
                  {
                    accessorKey: "employeeCode",
                    header: () => (
                      <button onClick={() => sortBy("employeeCode")}>
                        Code ↕
                      </button>
                    ),
                  },
                  { accessorKey: "department.name", header: "Department" },
                  {
                    accessorKey: "designation",
                    header: () => (
                      <button onClick={() => sortBy("designation")}>
                        Designation ↕
                      </button>
                    ),
                  },
                  {
                    accessorKey: "status",
                    header: "Status",
                    cell: ({ row }) => <Badge value={row.original.status} />,
                  },
                ]}
              />
              <div className="pagination">
                <span>
                  {d.total} employees · Page {page} of{" "}
                  {Math.max(1, Math.ceil(d.total / 15))}
                </span>
                <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <Button
                  disabled={page * 15 >= d.total}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </>
          )}
        </Load>
      </article>
      {edit && <Editor close={() => setEdit(false)} />}
    </>
  );
}
export function Profile() {
  const { id } = useParams(),
    user = useAccount(),
    q = useResource<Person>("/employees/" + id);
  const [tab, setTab] = useState("Overview"),
    [edit, setEdit] = useState(false),
    [archive, setArchive] = useState(false),
    [provision, setProvision] = useState(false);
  const save = useWrite(() => {
    setArchive(false);
    setProvision(false);
  });
  return (
    <Load query={q}>
      {(p) => (
        <>
          <Heading
            title={p.fullName}
            sub={p.designation + " · " + p.department?.name}
            action={
              user.role !== "employee" &&
              p.status === "Active" && (
                <Button onClick={() => setEdit(true)}>
                  <Pencil size={15} /> Edit employee
                </Button>
              )
            }
          />
          <div className="tabs">
            {["Overview", "Attendance", "Leave history", "Activity"].map(
              (t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => setTab(t)}
                >
                  {t}
                </button>
              ),
            )}
          </div>
          {tab === "Overview" ? (
            <article className="card">
              <div className="panelTitle">
                <h2>Employment details</h2>
                <Badge value={p.status} />
              </div>
              <dl className="details">
                {Object.entries({
                  "Employee code": p.employeeCode,
                  "Work email": p.email,
                  Phone: p.phone || "—",
                  Department: p.department?.name,
                  "Reporting manager": p.manager?.fullName || "—",
                  "Joining date": p.joiningDate,
                  ...(p.salary !== undefined && {
                    "Annual salary": p.salary.toLocaleString(),
                  }),
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="row">
                {user.role === "admin" &&
                  !user.demo &&
                  p.status === "Active" && (
                    <Button onClick={() => setProvision(true)}>
                      Provision account
                    </Button>
                  )}
                {user.role !== "employee" &&
                  p._id !== user.employee &&
                  p.status === "Active" && (
                    <Button onClick={() => setArchive(true)}>
                      Archive employee
                    </Button>
                  )}
              </div>
            </article>
          ) : tab === "Attendance" ? (
            <Calendar employee={p._id} />
          ) : tab === "Activity" ? (
            <Activity employee={p._id} />
          ) : (
            <Leaves employee={p._id} />
          )}
          {edit && <Editor person={p} close={() => setEdit(false)} />}
          <Modal
            open={archive}
            close={() => setArchive(false)}
            title="Archive employee?"
          >
            <p>
              {p.fullName} will leave the active directory and lose account
              access. Attendance and leave history stay available.
            </p>
            <ErrorBox error={save.error} />
            <Button
              disabled={save.isPending}
              onClick={() =>
                save.mutate({ path: "/employees/" + id, method: "delete" })
              }
            >
              Confirm archive
            </Button>
          </Modal>
          <Modal
            open={provision}
            close={() => setProvision(false)}
            title="Provision account"
          >
            <p>Create an account for {p.email}.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                save.mutate({
                  path: "/auth/accounts",
                  body: { employee: id, ...Object.fromEntries(data) },
                });
              }}
            >
              <label>
                Role
                <select name="role">
                  <option value="employee">Employee</option>
                  <option value="hr">HR Manager</option>
                </select>
              </label>
              <label>
                Initial password
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  required
                />
              </label>
              <ErrorBox error={save.error} />
              <Button disabled={save.isPending}>Create account</Button>
            </form>
          </Modal>
        </>
      )}
    </Load>
  );
}
