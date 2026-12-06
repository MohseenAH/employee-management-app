import { useEffect, useRef, useState } from "react";
import {
  NavLink,
  Link,
  Outlet,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  LayoutDashboard,
  UsersRound,
  CalendarCheck,
  CalendarDays,
  Building2,
  ChartNoAxesCombined,
  ListChecks,
  PanelLeftClose,
  Menu,
  Search,
  Moon,
  Sun,
  ChevronDown,
  ChevronRight,
  UserRound,
  LogOut,
} from "lucide-react";
import { useAccount, useSession } from "../lib/session";
import { roleNames } from "../lib/types";
import { logout } from "../lib/api";
import { Avatar, Brand, ErrorBox, Modal } from "../ui";
export function Shell() {
  const user = useAccount(),
    { setUser } = useSession(),
    navigate = useNavigate(),
    location = useLocation();
  const [collapsed, setCollapsed] = useState(false),
    [drawer, setDrawer] = useState(false),
    [menu, setMenu] = useState(false),
    [search, setSearch] = useState(""),
    [find, setFind] = useState(false),
    [error, setError] = useState<unknown>(null);
  const [dark, setDark] = useState(
    () => localStorage.getItem("hub-theme") === "dark",
  );
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("hub-theme", dark ? "dark" : "light");
  }, [dark]);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    function closeOutside(e: PointerEvent) {
      if (
        e.target instanceof Node &&
        !menuPanel.current?.contains(e.target) &&
        !menuButton.current?.contains(e.target)
      )
        setMenu(false);
    }
    function closeOnEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenu(false);
        menuButton.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menu]);
  const manager = user.role !== "employee";
  const items = [
    { path: "/app", name: "Overview", icon: LayoutDashboard },
    ...(manager
      ? [{ path: "/app/employees", name: "Employees", icon: UsersRound }]
      : [
          {
            path: "/app/employees/" + user.employee,
            name: "My profile",
            icon: UserRound,
          },
        ]),
    { path: "/app/attendance", name: "Attendance", icon: CalendarCheck },
    { path: "/app/leaves", name: "Leave requests", icon: CalendarDays },
    ...(manager
      ? [
          { path: "/app/departments", name: "Departments", icon: Building2 },
          { path: "/app/reports", name: "Reports", icon: ChartNoAxesCombined },
          { path: "/app/activity", name: "Activity log", icon: ListChecks },
        ]
      : []),
  ];
  const current =
    items.find((i) => i.path === location.pathname) ||
    items.find(
      (i) => i.path !== "/app" && location.pathname.startsWith(i.path),
    );
  const nav = (
    <>
      <Link className="brandLink" to="/app" onClick={() => setDrawer(false)}>
        <Brand />
      </Link>
      <div className="navLabel">Workspace</div>
      <nav>
        {items.map(({ path, name, icon: I }) => (
          <NavLink
            title={name}
            key={path}
            end={path === "/app"}
            to={path}
            onClick={() => setDrawer(false)}
          >
            <I size={19} />
            <span>{name}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sideBottom">
        {user.demo && (
          <div className="demoNote">
            <span /> Demo workspace
          </div>
        )}
        <button
          className="collapseButton"
          onClick={() => setCollapsed(!collapsed)}
          aria-label="Toggle sidebar"
        >
          <PanelLeftClose size={18} /> <span>Collapse sidebar</span>
        </button>
      </div>
    </>
  );
  async function exit() {
    try {
      await logout();
      setUser(null);
      navigate("/");
    } catch (e) {
      setError(e);
    }
  }
  return (
    <div className={"shell " + (collapsed ? "collapsed" : "")}>
      <aside>{nav}</aside>
      <Modal open={drawer} close={() => setDrawer(false)} title="Navigation">
        <div className="drawerNav">{nav}</div>
      </Modal>
      <div className="workspace">
        <header className="topbar">
          <button
            className="icon mobileOnly"
            aria-label="Open navigation"
            onClick={() => setDrawer(true)}
          >
            <Menu size={20} />
          </button>
          <div className="crumb">
            Workspace <ChevronRight size={13} />
            <b>{current?.name || "Profile"}</b>
          </div>
          <div className="row">
            {manager && (
              <button
                className="icon"
                aria-label="Search employees"
                onClick={() => setFind(true)}
              >
                <Search size={18} />
              </button>
            )}
            <button
              className="icon"
              aria-label="Change theme"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              className="accountMenu"
              ref={menuButton}
              aria-label="Account menu"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Avatar name={user.fullName} />
              <ChevronDown size={14} />
            </button>
          </div>
          {menu && (
            <div className="dropdown" ref={menuPanel}>
              <strong>{user.fullName}</strong>
              <small>{roleNames[user.role]}</small>
              {user.employee && (
                <Link
                  to={"/app/employees/" + user.employee}
                  onClick={() => setMenu(false)}
                >
                  My profile
                </Link>
              )}
              <button onClick={exit}>
                <LogOut size={15} /> Sign out
              </button>
              <ErrorBox error={error} />
            </div>
          )}
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
      <Modal open={find} close={() => setFind(false)} title="Search employees">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate("/app/employees?q=" + encodeURIComponent(search));
            setFind(false);
          }}
        >
          <label>
            Name, email or employee code
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button className="button primary">Search directory</button>
        </form>
      </Modal>
    </div>
  );
}
