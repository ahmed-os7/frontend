import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";

export default function Login() {
  const [form, setForm] = useState({ emailOrUserName: "", password: "" });
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  async function submit(e) {
    e.preventDefault(); setLoading(true);
    try { await login(form); toast.success("Signed in successfully."); nav("/app/dashboard", { replace: true }); }
    catch (err) { toast.error(err.status === 401 ? "Invalid username/email or password" : err.message || "Login failed"); }
    finally { setLoading(false); }
  }
  return (
    <AuthCard title="Welcome back" subtitle="Continue the active-learning loop from your workspace.">
      <form onSubmit={submit} className="form auth-form">
        <label><span>Username or email</span><input placeholder="ahmed_osama_1007" value={form.emailOrUserName} onChange={(e) => setForm({ ...form, emailOrUserName: e.target.value })} required /></label>
        <label><span>Password</span><input type="password" placeholder="••••••••••" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label>
        <button className="btn primary auth-submit" disabled={loading}>{loading ? "Signing in..." : "Sign in"}</button>
      </form>
      <div className="auth-links"><Link to="/register">Create account</Link><Link to="/forgot-password">Forgot password?</Link></div>
    </AuthCard>
  );
}

export function AuthCard({ title, subtitle, children }) {
  return (
    <div className="auth-screen">
      <div className="auth-art">
        <div className="art-card top"><b>Entropy Queue</b><span>5 uncertain samples selected</span></div>
        <div className="art-card middle"><b>Model Accuracy</b><strong>0.85</strong></div>
        <div className="art-card bottom"><b>Human Oracle</b><span>Ready for labeling</span></div>
      </div>
      <div className="auth-panel premium-auth">
        <div className="brand auth-brand"><div className="logo">SL</div><div><strong>SmartLabeler</strong><span>AI labeling platform</span></div></div>
        <span className="eyebrow">Production Console</span>
        <h1>{title}</h1><p>{subtitle}</p>{children}
      </div>
    </div>
  );
}
