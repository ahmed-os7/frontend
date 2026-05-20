function safeValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.length ? `${value.length} items` : "0";
  if (typeof value === "object") {
    return value.status ?? value.state ?? value.message ?? value.name ?? value.version ?? value.value ?? value.count ?? JSON.stringify(value);
  }
  return String(value);
}

export default function StatCard({ label, value, hint }) {
  return (
    <div className="stat-card">
      <div className="stat-orb" />
      <span>{label}</span>
      <strong>{safeValue(value)}</strong>
      {hint && <small>{safeValue(hint)}</small>}
    </div>
  );
}
