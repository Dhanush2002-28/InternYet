import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { FullPageLoader } from "./FullPageLoader";
import { organization } from "../config/organization";

export function roleHome(role) {
  if (role === "mentor") return "/mentor";
  if (role === "admin") return "/admin";
  return "/student";
}

function InactiveAccountNotice() {
  const { signOut, profile } = useAuth();
  const [error, setError] = useState("");
  const deleted = profile?.accountStatus === "deleted";

  async function handleSignOut() {
    setError("");
    try {
      await signOut();
    } catch (signOutError) {
      console.error("Could not sign out restricted account:", signOutError);
      setError("Could not sign out. Please try again.");
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand auth-brand">
          <span className="brand-mark">VC</span>
          <span className="brand-name">{organization.shortName}</span>
        </div>
        <h1 className="auth-title">{deleted ? "Account permanently deleted" : "Account deactivated"}</h1>
        <p className="auth-sub">
          {deleted
            ? "This learner account was permanently deleted and its records were archived. Contact the admin if you need help."
            : "This learner account has been deactivated by the admin. Contact the admin if you think this is a mistake."}
        </p>
        {error && <div className="notice notice-error">{error}</div>}
        <a className="btn btn-ghost btn-block" href={`mailto:${organization.email}`}>
          Contact admin: {organization.email}
        </a>
        <button type="button" className="btn btn-primary btn-block" onClick={handleSignOut}>
          Sign out
        </button>
      </div>
    </div>
  );
}

function ProfileUnavailableNotice() {
  const { signOut } = useAuth();
  const [error, setError] = useState("");

  async function handleSignOut() {
    setError("");
    try {
      await signOut();
    } catch (signOutError) {
      console.error("Could not sign out while profile is unavailable:", signOutError);
      setError("Could not sign out. Please try again.");
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand auth-brand">
          <span className="brand-mark">VC</span>
          <span className="brand-name">{organization.shortName}</span>
        </div>
        <h1 className="auth-title">Profile unavailable</h1>
        <p className="auth-sub">
          Your sign-in succeeded, but the portal could not load or create your profile. New account creation
          may be paused. Sign out and try again; if this continues, contact the admin to check registration
          status and Firestore permissions.
        </p>
        {error && <div className="notice notice-error">{error}</div>}
        <a className="btn btn-ghost btn-block" href={`mailto:${organization.email}`}>
          Contact admin: {organization.email}
        </a>
        <button type="button" className="btn btn-primary btn-block" onClick={handleSignOut}>
          Sign out
        </button>
      </div>
    </div>
  );
}

export default function ProtectedRoute({ roles, children }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageLoader label="Checking your session…" />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (profile?.accountStatus === "inactive" || profile?.accountStatus === "deleted") {
    return <InactiveAccountNotice />;
  }
  if (user.needsPasswordSetup) return <Navigate to="/setup-password" replace />;
  if (!profile) return <ProfileUnavailableNotice />;
  if (roles && !roles.includes(profile.role)) return <Navigate to="/forbidden" replace />;
  return children ? <>{children}</> : <Outlet />;
}