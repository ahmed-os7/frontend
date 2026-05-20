import { NavLink } from "react-router-dom";

const links = [
  { label: "Dashboard", to: "/app/dashboard", icon: "▦", desc: "Overview" },
  { label: "Images", to: "/app/images", icon: "▣", desc: "Dataset" },
  { label: "Predictions", to: "/app/predictions", icon: "⌁", desc: "Inference" },
  { label: "Active Learning", to: "/app/active-learning", icon: "◇", desc: "Human loop" },
  { label: "Retrain", to: "/app/retrain", icon: "↻", desc: "Improve" },
  { label: "Model", to: "/app/model", icon: "◌", desc: "Metrics" },
  { label: "Account", to: "/app/account", icon: "◍", desc: "Profile" },
];

export default function Sidebar({ onLogout }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-glow" />
      <div className="brand brand-panel">
        <div className="logo">SL</div>
        <div>
          <strong>SmartLabeler</strong>
          <span>Active Learning Studio</span>
        </div>
      </div>

      <div className="side-section-label">Workspace</div>
      <nav className="side-nav">
        {links.map((item) => (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => `side-link ${isActive ? "active" : ""}`}>
            <span className="side-icon">{item.icon}</span>
            <span className="side-copy">
              <b>{item.label}</b>
              <small>{item.desc}</small>
            </span>
          </NavLink>
        ))}
      </nav>

      <div className="side-status">
        <span className="pulse-dot" />
        <div>
          <b>Production API</b>
          <small>Connected backend workflow</small>
        </div>
      </div>
      <button className="side-logout" onClick={onLogout}>Logout</button>
    </aside>
  );
}
