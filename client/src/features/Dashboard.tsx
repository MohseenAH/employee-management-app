import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  UsersRound,
  UserCheck,
  CalendarMinus,
  UserX,
  ArrowUpRight,
  CalendarDays,
  Download,
  Clock3,
} from "lucide-react";
import { useAccount } from "../lib/session";
import { csv } from "../lib/api";
import { useDepartments, useDashboard } from "../lib/workforce";
import { Avatar, Button, DateText, Empty, Heading, Load, Table } from "../ui";
const palette = ["#514be7", "#9289ee", "#45a795", "#e3ab58", "#9da7b8"];
export function Dashboard({ reports = false }: { reports?: boolean }) {
  const user = useAccount(),
    personal = user.role === "employee";
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [department, setDepartment] = useState("");
  const query = useDashboard({
    from: from || undefined,
    to: to || undefined,
    department: department || undefined,
  });
  const deps = useDepartments(!personal);
  return (
    <>
      <Heading
        title={
          reports
            ? "Workforce reports"
            : personal
              ? "My overview"
              : "Workforce overview"
        }
        sub={
          reports
            ? "Attendance, headcount and time away across your organization."
            : personal
              ? "Your attendance, leave and recent activity."
              : "A daily view of your people, attendance and time away."
        }
        action={
          <span className="dateChip">
            <CalendarDays size={15} />
            <DateText date={user.today} />
          </span>
        }
      />
      {reports && (
        <div className="toolbar">
          <label>
            Department
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              <option value="">All departments</option>
              {deps.data?.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {query.isError && (from || to) && (
        <Button
          onClick={() => {
            setFrom("");
            setTo("");
          }}
        >
          Reset date range
        </Button>
      )}
      <Load query={query}>
        {(d) => (
          <>
            <div className="statGrid">
              {(
                [
                  {
                    key: "Active",
                    title: "Active employees",
                    icon: UsersRound,
                  },
                  { key: "Present", title: "Present today", icon: UserCheck },
                  { key: "Absent", title: "Absent today", icon: UserX },
                  {
                    key: "Leave",
                    title: "On leave today",
                    icon: CalendarMinus,
                  },
                ] as const
              ).map(({ key, title, icon: I }, i) => (
                <article className="card stat" key={key}>
                  <span className={"metricIcon m" + i}>
                    <I size={18} />
                  </span>
                  <span>{title}</span>
                  <strong>{d.metrics[key]}</strong>
                </article>
              ))}
            </div>
            <div className="dashboardGrid">
              <article className="card chartCard">
                <div className="panelTitle">
                  <div>
                    <h2>Attendance trend</h2>
                    <p>Daily attendance by status</p>
                  </div>
                </div>
                <div className="range">
                  <label>
                    From
                    <input
                      type="date"
                      value={from || d.from}
                      max={to || d.to}
                      onChange={(e) => setFrom(e.target.value)}
                    />
                  </label>
                  <label>
                    To
                    <input
                      type="date"
                      min={from || d.from}
                      value={to || d.to}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </label>
                </div>
                <div
                  className="plot"
                  role="img"
                  aria-label={
                    "Attendance trend from " + d.from + " through " + d.to
                  }
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={d.trend}
                      margin={{ left: -28, right: 12, top: 8, bottom: 0 }}
                    >
                      <CartesianGrid
                        stroke="var(--line)"
                        strokeDasharray="3 4"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(v) => v.slice(5)}
                        minTickGap={28}
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                      />
                      <YAxis
                        allowDecimals={false}
                        axisLine={false}
                        tickLine={false}
                        fontSize={11}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "var(--surface)",
                          borderColor: "var(--line)",
                        }}
                      />
                      {(["Present", "Absent", "Leave"] as const).map((s, i) => (
                        <Area
                          key={s}
                          type="linear"
                          dataKey={s}
                          stroke={[palette[0], palette[3], palette[2]][i]}
                          fill={[palette[0], palette[3], palette[2]][i]}
                          fillOpacity={0.09}
                          strokeWidth={2}
                          isAnimationActive={false}
                        />
                      ))}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="legend">
                  {["Present", "Absent", "Leave"].map((s, i) => (
                    <span key={s}>
                      <i
                        style={{
                          background: [palette[0], palette[3], palette[2]][i],
                        }}
                      />
                      {s}
                    </span>
                  ))}
                </div>
              </article>
              <article className="card">
                <div className="panelTitle">
                  <div>
                    <h2>Action required</h2>
                    <p>Items needing attention today</p>
                  </div>
                  <Clock3 size={18} />
                </div>
                <Link className="actionItem" to="/app/leaves">
                  <div>
                    <span className="counter">{d.pending}</span>
                    <b>Pending leave requests</b>
                  </div>
                  <ArrowUpRight size={17} />
                </Link>
                <Link className="actionItem" to="/app/attendance">
                  <div>
                    <span className="counter neutral">
                      {d.metrics.Unmarked}
                    </span>
                    <b>Unmarked attendance</b>
                  </div>
                  <ArrowUpRight size={17} />
                </Link>
                {!personal && (
                  <>
                    <h3 className="divider">Department distribution</h3>
                    {d.departments.map((dept, i) => (
                      <div className="deptBar" key={dept.name}>
                        <div>
                          <span>{dept.name}</span>
                          <b>{dept.Active}</b>
                        </div>
                        <div className="track">
                          <i
                            style={{
                              width:
                                (dept.Active / Math.max(d.metrics.Active, 1)) *
                                  100 +
                                "%",
                              background: palette[i % 5],
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </article>
            </div>
            {reports ? (
              <article className="card">
                <div className="panelTitle">
                  <div>
                    <h2>Attendance report</h2>
                    <p>
                      {Object.entries(d.utilization)
                        .map(([k, v]) => k + " leave · " + v + " days")
                        .join(" / ")}
                    </p>
                  </div>
                  <Button
                    onClick={() =>
                      csv(
                        "attendance-report",
                        ["Date", "Present", "Absent", "Approved leave"],
                        d.trend.map((r) => [
                          r.date,
                          r.Present,
                          r.Absent,
                          r.Leave,
                        ]),
                      )
                    }
                  >
                    <Download size={14} /> Export CSV
                  </Button>
                </div>
                <Table
                  sort
                  rows={d.trend}
                  columns={["date", "Present", "Absent", "Leave"].map((k) => ({
                    accessorKey: k,
                    header: k === "date" ? "Date" : k,
                  }))}
                />
              </article>
            ) : (
              <div className="dashboardGrid">
                <article className="card">
                  <div className="panelTitle">
                    <h2>{personal ? "My profile" : "Recent employees"}</h2>
                    {!personal && (
                      <Link to="/app/employees">View directory ↗</Link>
                    )}
                  </div>
                  {!d.recent.length && <Empty>No employees yet</Empty>}
                  {d.recent.map((p) => (
                    <Link
                      className="personRow"
                      key={p._id}
                      to={"/app/employees/" + p._id}
                    >
                      <Avatar name={p.fullName} />
                      <div>
                        <b>{p.fullName}</b>
                        <small>{p.employeeCode}</small>
                      </div>
                      <span>{p.department?.name}</span>
                    </Link>
                  ))}
                </article>
                <article className="card">
                  <div className="panelTitle">
                    <h2>Recent activity</h2>
                  </div>
                  {!d.activity.length && <Empty>No activity yet</Empty>}
                  {d.activity.map((row) => (
                    <div className="event" key={row._id}>
                      <i />
                      <div>
                        <b>{row.action}</b>
                        <small>
                          {row.actor} · <DateText date={row.createdAt} />
                        </small>
                      </div>
                    </div>
                  ))}
                </article>
              </div>
            )}
          </>
        )}
      </Load>
    </>
  );
}
