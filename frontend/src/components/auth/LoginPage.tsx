import React, { useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { Icon } from "../shared/Icons";

type LoginTab = "password" | "register";

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";
const labelClass = "block space-y-2 text-sm font-medium text-slate-700";

export function LoginPage() {
  const { login, register, backendReachable } = useAuth();
  const [tab, setTab] = useState<LoginTab>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const switchTab = (next: LoginTab) => {
    setTab(next);
    setErrMsg(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setErrMsg(null);
    setInfoMsg(null);
    try {
      if (tab === "register") await register({ name, email, password, role: "FREELANCER" });
      else await login({ provider: "password", email, password });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setErrMsg(msg.includes("Request failed (500)")
        ? "Unable to complete sign-in right now. Please try again in a moment."
        : msg);
    } finally {
      setBusy(false);
    }
  };

  const emailField = (label: string) => (
    <label className={labelClass}>
      <span>{label}</span>
      <input className={fieldClass} type="email" autoComplete="email" required value={email}
        onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
    </label>
  );

  const tabs: { id: LoginTab; label: string }[] = [
    { id: "password", label: "Sign in" }, { id: "register", label: "Create account" },
  ];
  const title = tab === "register" ? "Create your account" : "Welcome back";
  const action = busy ? "Please wait…" : tab === "register" ? "Create account" : "Sign in";

  return (
    <main className="min-h-screen bg-[#f5f6fb] px-4 py-6 text-slate-900 sm:px-8 sm:py-10">
      <div className="mx-auto grid min-h-[min(820px,calc(100vh-3rem))] max-w-6xl overflow-hidden rounded-[28px] border border-white bg-white shadow-[0_24px_90px_-32px_rgba(27,35,70,0.25)] lg:grid-cols-[1fr_0.92fr]">
        <aside className="relative hidden overflow-hidden bg-[#17152f] p-10 text-white lg:flex lg:flex-col xl:p-14">
          <div className="pointer-events-none absolute -right-36 -top-28 h-[480px] w-[480px] rounded-full bg-indigo-500/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-48 -left-24 h-[480px] w-[480px] rounded-full bg-fuchsia-500/20 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-400 text-white shadow-lg shadow-indigo-950/40"><Icon name="lock" size={20} /></span>
            <span className="text-lg font-bold tracking-tight">MilestoneLock</span>
          </div>
          <div className="relative my-auto py-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-indigo-100">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> A clearer way to work together
            </span>
            <h1 className="mt-6 max-w-lg text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">Good work deserves <span className="text-indigo-300">clear protection.</span></h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-indigo-100/70">Agree on milestones, keep evidence organized, and know where project funds stand at every step.</p>

            <div className="relative mt-12 rounded-2xl border border-white/15 bg-white/[0.08] p-5 shadow-2xl shadow-black/20 backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <div><p className="text-xs text-indigo-100/60">PROJECT OVERVIEW</p><p className="mt-1 font-semibold">Brand identity refresh</p></div>
                <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-medium text-emerald-200">On track</span>
              </div>
              <div className="mt-6 flex items-end gap-2" aria-label="Weekly project progress">
                {[34, 48, 40, 64, 54, 82, 70, 96, 74, 88, 66, 100].map((height, index) => <div key={index} className="flex-1 rounded-t-md bg-gradient-to-t from-indigo-500/50 to-fuchsia-300/90" style={{ height: `${height}px` }} />)}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-indigo-100/65"><span>3 of 4 milestones complete</span><span className="font-semibold text-white">75%</span></div>
            </div>
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-400/15 text-emerald-300"><Icon name="shield" size={17} /></span>
              <div><p className="text-sm font-medium">Funds secured</p><p className="mt-0.5 text-xs text-indigo-100/60">$4,800 held for approved milestones</p></div>
              <span className="ml-auto text-xs text-emerald-200">Protected</span>
            </div>
          </div>
          <p className="relative flex items-center gap-2 border-t border-white/10 pt-5 text-xs text-indigo-100/60"><Icon name="shield" size={14} /> Private evidence. Transparent project activity.</p>
        </aside>

        <section className="flex flex-col px-5 py-6 sm:px-10 lg:px-12 xl:px-16">
          <header className="flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-600 text-white"><Icon name="lock" size={18} /></span>
            <span className="font-bold tracking-tight">MilestoneLock</span>
          </header>
          <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-9 lg:py-12">
            <div className="mb-7">
              <p className="text-sm font-semibold text-indigo-700">Your workspace</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">{tab === "register" ? "Create your Freelancer account. Clients join via an email invite link." : "Sign in to continue to your MilestoneLock dashboard."}</p>
            </div>

            {!backendReachable && <div role="status" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-800">Service is temporarily unavailable. Please verify the server is running and try again.</div>}

            <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1" role="tablist" aria-label="Authentication method">
              {tabs.map(({ id, label }) => <button key={id} type="button" role="tab" aria-selected={tab === id}
                className={`rounded-lg px-2 py-2.5 text-xs font-semibold transition sm:text-sm ${tab === id ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/70" : "text-slate-500 hover:text-slate-800"}`}
                onClick={() => switchTab(id)}>{label}</button>)}
            </div>

            <form className="space-y-5" onSubmit={handleSubmit}>
              {tab === "password" && <>
                {emailField("Email address")}
                <label className={labelClass}><span>Password</span><input className={fieldClass} type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /></label>
              </>}
              {tab === "register" && <>
                <label className={labelClass}><span>Full name</span><input className={fieldClass} type="text" autoComplete="name" required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" /></label>
                {emailField("Email address")}
                <label className={labelClass}><span>Password <span className="font-normal text-slate-400">(minimum 8 characters)</span></span><input className={fieldClass} type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Choose a strong password" /></label>
              </>}
              {infoMsg && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-5 text-emerald-800">{infoMsg}</div>}
              {errMsg && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-700">{errMsg}</div>}
              <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-900/15 transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 disabled:cursor-wait disabled:opacity-70" disabled={busy}>{action}<span aria-hidden="true">→</span></button>
            </form>
            <p className="mt-6 text-center text-xs leading-5 text-slate-400">By continuing, you agree to use MilestoneLock for testnet and demo workflows.</p>
          </div>
          <footer className="mx-auto w-full max-w-[440px] border-t border-slate-200/80 pt-4 text-center text-xs text-slate-400">MilestoneLock <span className="px-1.5">·</span> Milestone escrow &amp; dispute protection</footer>
        </section>
      </div>
    </main>
  );
}
