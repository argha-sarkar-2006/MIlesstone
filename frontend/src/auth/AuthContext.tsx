import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  ApiClientError,
  authChallenge,
  authEmailChallenge,
  authLogin,
  authLogout,
  authRegister,
  fetchAuthSession,
  issueWalletSiweNonce,
  verifyWalletSiwe,
  type AuthSessionData,
  type SingleLoginPayload,
} from "../api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

type AuthContextValue = {
  status: AuthStatus;
  session: AuthSessionData | null;
  backendReachable: boolean;
  error: string | null;
  login: (payload: SingleLoginPayload) => Promise<void>;
  register: (input: { name: string; email: string; password: string; role: "CLIENT" | "FREELANCER" }) => Promise<void>;
  requestEmailToken: (email: string) => Promise<{ expiresAt: string; devToken?: string }>;
  loginWithWallet: (role?: "CLIENT" | "FREELANCER") => Promise<void>;
  linkWalletWithBrowser: () => Promise<string>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function requestBrowserSignature(): Promise<{ address: string; sign: (msg: string) => Promise<string> }> {
  if (!window.ethereum) {
    throw new Error("No browser wallet detected. Install MetaMask or sign in with Email & Password.");
  }
  const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
  const address = accounts?.[0];
  if (!address) throw new Error("No wallet account selected.");
  return {
    address,
    sign: (message: string) =>
      window.ethereum!.request({
        method: "personal_sign",
        params: [message, address],
      }) as Promise<string>,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<AuthSessionData | null>(null);
  const [backendReachable, setBackendReachable] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchAuthSession();
      setBackendReachable(true);
      if (data && data.user) {
        setSession(data);
        setStatus("authenticated");
      } else {
        setSession(null);
        setStatus("unauthenticated");
      }
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        setBackendReachable(true);
      } else {
        setBackendReachable(false);
      }
      setSession(null);
      setStatus("unauthenticated");
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (payload: SingleLoginPayload) => {
    setError(null);
    const data = await authLogin(payload);
    setBackendReachable(true);
    setSession(data);
    setStatus("authenticated");
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; role: "CLIENT" | "FREELANCER" }) => {
      setError(null);
      const data = await authRegister(input);
      setBackendReachable(true);
      setSession(data);
      setStatus("authenticated");
    },
    []
  );

  const requestEmailToken = useCallback(async (email: string) => {
    setError(null);
    const res = await authEmailChallenge(email);
    return { expiresAt: res.expiresAt, devToken: res.devToken };
  }, []);

  const loginWithWallet = useCallback(async (role?: "CLIENT" | "FREELANCER") => {
    setError(null);
    const { address, sign } = await requestBrowserSignature();
    const challenge = await authChallenge(address);
    const signature = await sign(challenge.message);

    const data = await authLogin({ provider: "siwe", message: challenge.message, signature, role });
    setBackendReachable(true);
    setSession(data);
    setStatus("authenticated");
  }, []);

  const linkWalletWithBrowser = useCallback(async () => {
    const { address, sign } = await requestBrowserSignature();
    const challenge = await issueWalletSiweNonce(address);
    const signature = await sign(challenge.message);
    const linked = await verifyWalletSiwe(challenge.message, signature);
    await refreshSession();
    return linked.address;
  }, [refreshSession]);

  const logout = useCallback(async () => {
    if (status === "authenticated") {
      await authLogout().catch(() => {});
    }
    setSession(null);
    setStatus("unauthenticated");
  }, [status]);

  return (
    <AuthContext.Provider
      value={{
        status,
        session,
        backendReachable,
        error,
        login,
        register,
        requestEmailToken,
        loginWithWallet,
        linkWalletWithBrowser,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
