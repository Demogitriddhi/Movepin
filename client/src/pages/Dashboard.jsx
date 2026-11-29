import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import {
  GridIcon, CarIcon, PlusIcon, CheckIcon, BellIcon, UserIcon, QrIcon, LogoutIcon, HomeIcon, MenuIcon,
} from "../components/dashboard/DashIcons.jsx";
import Vehicles, { VehicleForm, useVehicles, typeIcon, typeLabel, formatRegNo } from "../components/dashboard/Vehicles.jsx";
import { getMyQrCodes } from "../api/qrApi.js";
import QrCodes from "../components/dashboard/QrCodes.jsx";

const menu = [
  { id: "overview", label: "Overview", icon: <GridIcon /> },
  { id: "vehicles", label: "My Vehicles", icon: <CarIcon /> },
  { id: "add-vehicle", label: "Add Vehicle", icon: <PlusIcon /> },
  { id: "qr", label: "QR Codes", icon: <QrIcon /> },
  { id: "alerts", label: "Alerts", icon: <BellIcon /> },
  { id: "profile", label: "Profile", icon: <UserIcon /> },
];

// "2026-11-27 21:56:42" -> "27 Nov 2026, 9:56 pm"
const formatDate = (value, withTime = true) => {
  if (!value) return "—";
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
    ...(withTime && { hour: "numeric", minute: "2-digit" }),
  });
};

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

const EmptyState = ({ icon, title, text, action }) => (
  <div className="dash-empty">
    <div className="dash-empty-icon">{icon}</div>
    <h3>{title}</h3>
    <p>{text}</p>
    {action}
  </div>
);

const Overview = ({ user, goTo, vehicles, qrCodes }) => {
  const hasVehicle = vehicles.length > 0;
  const activeCount = vehicles.filter((v) => v.status === "active").length;
  const linkedQr = qrCodes.filter((q) => q.vehicle_id).length;
  const freeQr = qrCodes.length - linkedQr;

  const stats = [
    { label: "Registered vehicles", value: vehicles.length, icon: <CarIcon />, tab: "vehicles" },
    { label: "Active vehicles", value: activeCount, icon: <CheckIcon />, tab: "vehicles" },
    { label: "Active QR codes", value: linkedQr, icon: <QrIcon />, tab: "qr" },
    { label: "Inactive QR codes", value: freeQr, icon: <PlusIcon />, tab: "qr" },
  ];

  const steps = [
    { title: "Create your account", done: true },
    { title: "Add your first vehicle", done: hasVehicle, action: () => goTo("add-vehicle") },
    { title: "Activate a QR sticker", done: linkedQr > 0, action: () => goTo("qr") },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <>
      <section className="dash-hero">
        <div>
          <span className="eyebrow">{greeting()}</span>
          <h2>Welcome, {user.name.split(" ")[0]}!</h2>
          <p>
            {hasVehicle
              ? "Manage your vehicles and their smart QR stickers from one place."
              : "Your Movepin account is ready. Add a vehicle to get your smart QR sticker."}
          </p>
          <button type="button" className="btn btn-light" onClick={() => goTo(hasVehicle ? "vehicles" : "add-vehicle")}>
            {hasVehicle ? "My Vehicles" : "Add Vehicle"} <span className="btn-arrow">➜</span>
          </button>
        </div>
        <div className="dash-hero-badge" aria-hidden="true"><QrIcon /></div>
      </section>

      <section className="dash-stats">
        {stats.map((s) => (
          <button type="button" className="dash-card dash-stat" key={s.label} onClick={() => goTo(s.tab)}>
            <span className="dash-stat-icon">{s.icon}</span>
            <div>
              <strong>{s.value}</strong>
              <span>{s.label}</span>
            </div>
          </button>
        ))}
      </section>

      <section className="dash-grid-2">
        <div className="dash-card">
          <div className="dash-card-head">
            <h3>Getting started</h3>
            <span className="dash-pill">{doneCount}/{steps.length} done</span>
          </div>
          <div className="dash-progress"><span style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>
          <ul className="dash-steps">
            {steps.map((step, i) => (
              <li key={step.title} className={step.done ? "done" : ""}>
                <span className="dash-step-dot">{step.done ? "✓" : i + 1}</span>
                <span className="dash-step-title">{step.title}</span>
                {step.action && !step.done && (
                  <button type="button" className="dash-link" onClick={step.action}>Start →</button>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="dash-card">
          <div className="dash-card-head">
            <h3>Recent vehicles</h3>
            {hasVehicle && <button type="button" className="dash-link" onClick={() => goTo("vehicles")}>View all →</button>}
          </div>
          {hasVehicle ? (
            <ul className="recent-list">
              {vehicles.slice(0, 4).map((v) => (
                <li key={v.id}>
                  <span className="dash-stat-icon">{typeIcon(v.type)}</span>
                  <div className="recent-info">
                    <span className="vehicle-plate sm">{formatRegNo(v.registration_no)}</span>
                    <span>{typeLabel(v)} · {v.city}</span>
                  </div>
                  <span className={`dash-status ${v.status === "active" ? "active" : ""}`}>
                    {v.status === "active" ? "Active" : "Inactive"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No vehicles yet. <button type="button" className="dash-link" onClick={() => goTo("add-vehicle")}>Add one →</button></p>
          )}
        </div>
      </section>
    </>
  );
};

const Profile = ({ user }) => (
  <div className="dash-card dash-profile">
    <div className="dash-profile-top">
      <span className="dash-avatar lg">{user.name.charAt(0).toUpperCase()}</span>
      <div>
        <h3>{user.name}</h3>
        <span className={`dash-status ${user.is_active ? "active" : ""}`}>
          {user.is_active ? "Active" : "Disabled"}
        </span>
      </div>
    </div>
    <dl className="dash-details cols">
      <div><dt>Full name</dt><dd>{user.name}</dd></div>
      <div><dt>Email</dt><dd>{user.email}</dd></div>
      <div><dt>Phone</dt><dd>{user.phone}</dd></div>
      <div><dt>Account type</dt><dd className="cap">{user.role}</dd></div>
      <div><dt>Member since</dt><dd>{formatDate(user.created_at)}</dd></div>
      <div><dt>Last login</dt><dd>{formatDate(user.last_login)}</dd></div>
    </dl>
  </div>
);

const Dashboard = () => {
  const { user, token, logout } = useAuth();
  const vehicleState = useVehicles(token);
  // QR list for the Overview counts; refreshed whenever Overview is opened
  const [qrCodes, setQrCodes] = useState([]);
  // Success message carried from the Add Vehicle tab to My Vehicles
  const [vehicleNotice, setVehicleNotice] = useState("");
  const navigate = useNavigate();
  const [active, setActive] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const goTo = (id) => {
    setVehicleNotice("");
    setActive(id);
    setSidebarOpen(false);
  };

  const handleVehicleAdded = async (message) => {
    await vehicleState.reload();
    goTo("vehicles");
    setVehicleNotice(message);
  };

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  useEffect(() => {
    if (active !== "overview") return;
    getMyQrCodes(token).then((data) => setQrCodes(data.qrCodes)).catch(() => {});
  }, [active, token]);

  const title = menu.find((m) => m.id === active)?.label;

  return (
    <div className="dash">
      <aside className={`dash-sidebar ${sidebarOpen ? "open" : ""}`}>
        <Link to="/" className="logo">
          <span className="logo-mark">M</span>
          Movepin<span className="logo-dot">.</span>
        </Link>

        <nav className="dash-menu">
          {menu.map((item) => (
            <button
              type="button"
              key={item.id}
              className={active === item.id ? "active" : ""}
              onClick={() => goTo(item.id)}
              aria-current={active === item.id ? "page" : undefined}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="dash-menu dash-menu-bottom">
          <Link to="/"><HomeIcon /> Back to website</Link>
          <button type="button" onClick={handleLogout}><LogoutIcon /> Logout</button>
        </div>
      </aside>

      {sidebarOpen && <div className="dash-overlay" onClick={() => setSidebarOpen(false)} />}

      <div className="dash-main">
        <header className="dash-topbar">
          <button type="button" className="dash-menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
            <MenuIcon />
          </button>
          <h1>{title}</h1>
          <div className="dash-user">
            <div className="dash-user-text">
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </div>
            <span className="dash-avatar">{user.name.charAt(0).toUpperCase()}</span>
          </div>
        </header>

        <main className="dash-content">
          {active === "overview" && <Overview user={user} goTo={goTo} vehicles={vehicleState.vehicles} qrCodes={qrCodes} />}

          {active === "vehicles" && (
            <Vehicles
              key={vehicleNotice}
              token={token}
              {...vehicleState}
              initialNotice={vehicleNotice}
              onAdd={() => goTo("add-vehicle")}
            />
          )}

          {active === "add-vehicle" && (
            <VehicleForm token={token} onSaved={handleVehicleAdded} onCancel={() => goTo("vehicles")} />
          )}

          {active === "qr" && <QrCodes token={token} onChanged={vehicleState.reload} />}

          {active === "alerts" && (
            <div className="dash-card">
              <EmptyState
                icon={<BellIcon />}
                title="No alerts yet"
                text="When someone scans your vehicle's QR to ask you to move it, the alert will show up here."
              />
            </div>
          )}

          {active === "profile" && <Profile user={user} />}
        </main>
      </div>
    </div>
  );
};

export default Dashboard;
