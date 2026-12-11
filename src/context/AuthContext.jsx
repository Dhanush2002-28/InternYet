import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { isDemoMode, onAuthChange, refreshCurrentAuthUser, signOutUser } from "../data/auth";
import { getProfile, subscribeProfile } from "../data/store";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = null;
    onAuthChange(async (nextUser) => {
      if (cancelled) return;
      if (!nextUser) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      let nextProfile = null;
      for (let attempt = 0; attempt < 3 && !nextProfile; attempt += 1) {
        if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 150));
        try {
          nextProfile = await getProfile(nextUser.uid);
        } catch (err) {
          console.error("Failed to load profile:", err);
          break;
        }
      }
      if (cancelled) return;
      setUser(nextUser);
      setProfile(nextProfile);
      setLoading(false);
    })
      .then((cleanup) => {
        unsubscribe = cleanup;
        if (cancelled && typeof unsubscribe === "function") unsubscribe();
      })
      .catch((err) => {
        console.error("Could not initialize authentication:", err);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user?.uid) return undefined;
    return subscribeProfile(user.uid, setProfile);
  }, [user?.uid]);

  const refreshProfile = useCallback(async ({ refreshAuth = false } = {}) => {
    const current = isDemoMode || !refreshAuth ? user : await refreshCurrentAuthUser();
    if (!current) return;
    const nextProfile = await getProfile(current.uid);
    setUser(current);
    setProfile(nextProfile);
  }, [user]);

  const signOut = useCallback(async () => {
    await signOutUser();
  }, []);

  return (
    <AuthContext.Provider value={{ user, profile, loading, isDemoMode, refreshProfile, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}