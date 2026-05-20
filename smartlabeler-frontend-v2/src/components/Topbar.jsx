export default function Topbar({ user }) {
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.userName || user?.email || "Authenticated user";
  return (
    <header className="topbar">
      <div className="topbar-title">
        <span className="eyebrow">SmartLabeler Console</span>
        <h1>AI Image Labeling Workspace</h1>
        <p>Pool-based active learning: upload, predict, select uncertain samples, label, and retrain.</p>
      </div>
      <div className="topbar-actions">
        <div className="api-chip"><span className="pulse-dot"/> API Online</div>
        <div className="user-chip"><span>{name.slice(0, 2).toUpperCase()}</span><b>{name}</b></div>
      </div>
    </header>
  );
}
