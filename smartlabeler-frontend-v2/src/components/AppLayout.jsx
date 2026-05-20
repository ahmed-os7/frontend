import { Outlet, useNavigate } from "react-router-dom";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useAuth } from "../hooks/useAuth";

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  async function doLogout() {
    await logout();
    navigate("/login", { replace: true });
  }
  return (
    <div className="app-shell">
      <Sidebar onLogout={doLogout} />
      <main className="app-main">
        <Topbar user={user} />
        <Outlet />
      </main>
    </div>
  );
}
