import React, { useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { Icon } from "../shared/Icons";

type LoginTab = "password" | "register" | "siwe" | "token";

export function LoginPage() {
  const { login, register, requestEmailToken, loginWithWallet, backendReachable } = useAuth();
  const [tab, setTab] = useState<LoginTab>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [accountRole, setAccountRole] = useState<"CLIENT" | "FREELANCER">("CLIENT");
  const [token, setToken] = useState("");
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleSendToken = async () => {
    if (!email.trim()) {
      setErrMsg("Enter an email address first.");
      return;
    }
    setBusy(true);
    setErrMsg(null);
    setInfoMsg(null);
    try {
      const res = await requestEmailToken(email.trim());
      if (res.devToken) {
        setToken(res.devToken);
        setInfoMsg(`One-time code issued (${res.devToken}), expires ${res.expiresAt}`);
      } else {
        setInfoMsg(`Verification code sent to ${email.trim()} (expires ${res.expiresAt}).`);
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Failed to issue verification token");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    setInfoMsg(null);
    try {
      if (tab === "siwe") {
        await loginWithWallet(accountRole);
      } else if (tab === "token") {
        await login({ provider: "token", email, token });
      } else if (tab === "register") {
        await register({ name, email, password, role: accountRole });
      } else {
        await login({ provider: "password", email, password });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      if (msg.includes("Request failed (500)")) {
        setErrMsg("Unable to complete sign-in right now. Please try again in a moment.");
      } else {
        setErrMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-card card">
        <div className="login-header">
          <div className="login-brand">
            <span className="brand-icon">
              <Icon name="lock" size={16} strokeWidth={2.1} />
            </span>
            <div>
              <h1>MilestoneLock</h1>
              <p>Milestone escrow &amp; dispute protection</p>
            </div>
          </div>
          {!backendReachable && (
            <div className="login-alert login-alert-warn">
              Service is temporarily unavailable. Please verify the server is running and try again.
            </div>
          )}
        </div>

        <div className="login-tabs" role="tablist" aria-label="Authentication method">
          <button
            type="button"
            className={`login-tab ${tab === "password" ? "active" : ""}`}
            onClick={() => { setTab("password"); setErrMsg(null); setInfoMsg(null); }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`login-tab ${tab === "register" ? "active" : ""}`}
            onClick={() => { setTab("register"); setErrMsg(null); setInfoMsg(null); }}
          >
            Register
          </button>
          <button
            type="button"
            className={`login-tab ${tab === "siwe" ? "active" : ""}`}
            onClick={() => { setTab("siwe"); setErrMsg(null); setInfoMsg(null); }}
          >
            Wallet (SIWE)
          </button>
          <button
            type="button"
            className={`login-tab ${tab === "token" ? "active" : ""}`}
            onClick={() => { setTab("token"); setErrMsg(null); setInfoMsg(null); }}
          >
            Email Code
          </button>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          {tab === "password" && (
            <>
              <label className="form-field">
                <span>Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="client@milestonelock.local"
                />
              </label>
              <label className="form-field">
                <span>Password</span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
              </label>
            </>
          )}

          {tab === "register" && (
            <>
              <label className="form-field">
                <span>Full name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </label>
              <label className="form-field">
                <span>Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>
              <label className="form-field">
                <span>Password (minimum 8 characters)</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Choose a strong password"
                />
              </label>
              <label className="form-field">
                <span>Account Role</span>
                <select value={accountRole} onChange={(e) => setAccountRole(e.target.value as "CLIENT" | "FREELANCER")}>
                  <option value="CLIENT">Client (create &amp; fund escrows)</option>
                  <option value="FREELANCER">Freelancer (accept &amp; deliver milestones)</option>
                </select>
              </label>
            </>
          )}

          {tab === "token" && (
            <>
              <label className="form-field">
                <span>Registered Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                <label className="form-field" style={{ flex: 1 }}>
                  <span>One-time verification code</span>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="6-digit code"
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ height: 36, whiteSpace: "nowrap" }}
                  disabled={busy}
                  onClick={() => void handleSendToken()}
                >
                  Send code
                </button>
              </div>
            </>
          )}

          {tab === "siwe" && (
            <>
              <div className="info-callout">
                Connect your Ethereum wallet and approve the signature prompt to sign in securely.
              </div>
              <label className="form-field">
                <span>Role (for first-time wallet registration)</span>
                <select value={accountRole} onChange={(e) => setAccountRole(e.target.value as "CLIENT" | "FREELANCER")}>
                  <option value="CLIENT">Client</option>
                  <option value="FREELANCER">Freelancer</option>
                </select>
              </label>
            </>
          )}

          {infoMsg && <div className="info-callout">{infoMsg}</div>}
          {errMsg && <div className="login-alert login-alert-error">{errMsg}</div>}

          <button type="submit" className="btn btn-primary login-submit" disabled={busy}>
            {busy
              ? "Please wait..."
              : tab === "siwe"
                ? "Connect Wallet & Sign In"
                : tab === "register"
                  ? "Create Account"
                  : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
