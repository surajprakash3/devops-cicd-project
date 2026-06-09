import { useState } from "react";
import * as api from "./api";
import "./AuthPage.css";

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [error, setError]   = useState("");
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "register") {
      if (!form.name.trim())  { setError("Full name is required"); return; }
      if (!form.email.trim()) { setError("Email is required"); return; }
      if (form.password.length < 6) { setError("Password must be at least 6 characters"); return; }
      if (form.password !== form.confirm) { setError("Passwords do not match"); return; }
    }
    if (!form.email.trim() || !form.password) { setError("Email and password are required"); return; }

    setLoading(true);
    try {
      let res;
      if (mode === "register") {
        res = await api.register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      } else {
        res = await api.login({ email: form.email.trim(), password: form.password });
      }
      localStorage.setItem("sp_token", res.token);
      localStorage.setItem("sp_user", JSON.stringify(res.user));
      onAuth(res.user);
    } catch (err) {
      setError(err?.response?.data?.error || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const switchMode = () => {
    setMode(m => m === "login" ? "register" : "login");
    setError("");
    setForm({ name: "", email: "", password: "", confirm: "" });
  };

  return (
    <div className="auth-shell">
      {/* Left panel — branding */}
      <div className="auth-left">
        <div className="auth-brand">
          <div className="auth-brand-icon">📚</div>
          <h1 className="auth-brand-name">StudyPlan</h1>
          <p className="auth-brand-tag">Your smart study companion</p>
        </div>
        <div className="auth-features">
          {[
            ["⏱", "Pomodoro Focus Timer", "Stay focused with timed study sessions"],
            ["✅", "Task Management",      "Track assignments with priorities & deadlines"],
            ["📊", "Progress Analytics",   "Visualise your weekly study hours & streaks"],
            ["🎯", "Goal Tracking",        "Set goals and celebrate achievements"],
          ].map(([icon, title, desc]) => (
            <div key={title} className="auth-feature">
              <div className="auth-feature-icon">{icon}</div>
              <div>
                <div className="auth-feature-title">{title}</div>
                <div className="auth-feature-desc">{desc}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="auth-left-glow" />
      </div>

      {/* Right panel — form */}
      <div className="auth-right">
        <div className="auth-card">
          {/* Header */}
          <div className="auth-card-header">
            <div className="auth-card-icon">
              {mode === "login" ? "👋" : "🎉"}
            </div>
            <h2>{mode === "login" ? "Welcome back!" : "Create your account"}</h2>
            <p>{mode === "login" ? "Sign in to continue your study journey" : "Start planning smarter today"}</p>
          </div>

          {/* Tabs */}
          <div className="auth-tabs">
            <button className={`auth-tab ${mode==="login" ? "active" : ""}`} onClick={() => { setMode("login"); setError(""); }}>
              Sign In
            </button>
            <button className={`auth-tab ${mode==="register" ? "active" : ""}`} onClick={() => { setMode("register"); setError(""); }}>
              Sign Up
            </button>
          </div>

          {/* Form */}
          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === "register" && (
              <div className="auth-field" style={{animation:"fadeSlide .25s ease"}}>
                <label className="auth-label">Full Name</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon">👤</span>
                  <input
                    className="auth-input"
                    type="text"
                    placeholder="John Doe"
                    value={form.name}
                    onChange={set("name")}
                    autoComplete="name"
                  />
                </div>
              </div>
            )}

            <div className="auth-field">
              <label className="auth-label">Email Address</label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon">✉️</span>
                <input
                  className="auth-input"
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={set("email")}
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="auth-field">
              <label className="auth-label">Password</label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon">🔒</span>
                <input
                  className="auth-input"
                  type={showPass ? "text" : "password"}
                  placeholder={mode === "register" ? "Min. 6 characters" : "Your password"}
                  value={form.password}
                  onChange={set("password")}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
                <button type="button" className="auth-eye" onClick={() => setShowPass(s => !s)} tabIndex={-1}>
                  {showPass ? "🙈" : "👁"}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <div className="auth-field" style={{animation:"fadeSlide .25s ease"}}>
                <label className="auth-label">Confirm Password</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon">🔒</span>
                  <input
                    className="auth-input"
                    type={showPass ? "text" : "password"}
                    placeholder="Repeat your password"
                    value={form.confirm}
                    onChange={set("confirm")}
                    autoComplete="new-password"
                  />
                </div>
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="auth-error">
                <span>⚠️</span> {error}
              </div>
            )}

            {/* Strength bar (register only) */}
            {mode === "register" && form.password.length > 0 && (
              <div className="auth-strength">
                <div className="auth-strength-track">
                  <div
                    className="auth-strength-fill"
                    style={{
                      width: `${Math.min((form.password.length / 12) * 100, 100)}%`,
                      background: form.password.length < 6 ? "var(--rose)"
                        : form.password.length < 10 ? "var(--amber)" : "var(--emerald)",
                    }}
                  />
                </div>
                <span className="auth-strength-label">
                  {form.password.length < 6 ? "Weak" : form.password.length < 10 ? "Good" : "Strong"}
                </span>
              </div>
            )}

            {/* Submit */}
            <button type="submit" className="auth-submit" disabled={loading}>
              {loading ? (
                <span className="auth-spinner" />
              ) : (
                mode === "login" ? "Sign In →" : "Create Account →"
              )}
            </button>
          </form>

          {/* Footer switch */}
          <div className="auth-switch">
            {mode === "login" ? (
              <>Don't have an account?{" "}
                <button className="auth-switch-btn" onClick={switchMode}>Sign Up</button>
              </>
            ) : (
              <>Already have an account?{" "}
                <button className="auth-switch-btn" onClick={switchMode}>Sign In</button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
