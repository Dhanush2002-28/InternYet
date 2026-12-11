import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  canUseGoogle,
  isDemoMode,
  linkGoogleToCurrentUser,
  signInWithGoogle,
  signOutUser
} from "../data/auth";
import { getRegistrationSettings, subscribeRegistrationSettings } from "../data/store";
import { auth } from "../firebase/app";
import { friendlyAuthError } from "../utils/validators";
import { roleHome } from "../components/ProtectedRoute";
import { FullPageLoader } from "../components/FullPageLoader";
import InstallAppPrompt from "../components/InstallAppPrompt";
import ContactFooter from "../components/ContactFooter";
import SignupStepper from "../components/SignupStepper";
import RegistrationPausedNotice from "../components/RegistrationPausedNotice";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function hasProvider(user, providerId) {
  return Boolean(user?.providerData?.some((provider) => provider.providerId === providerId));
}

export default function Register() {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [registrationSettings, setRegistrationSettings] = useState(null);
  const currentFirebaseUser = auth?.currentUser;
  const legacyPhoneUser = !user && currentFirebaseUser?.phoneNumber && !currentFirebaseUser.email;
  const googleLinked = hasProvider(currentFirebaseUser, "google.com");

  useEffect(() => subscribeRegistrationSettings(setRegistrationSettings), []);

  if (loading) return <FullPageLoader label="Preparing your account…" />;
  if (user?.needsPasswordSetup) return <Navigate to="/setup-password" replace />;
  if (user && profile) {
    if (profile.role !== "student") return <Navigate to={roleHome(profile.role)} replace />;
    if (profile.registrationSubmittedAt || profile.offerLetter) return <Navigate to="/student" replace />;
    return <Navigate to="/complete-profile" replace />;
  }

  const registrationClosed = registrationSettings?.accepting === false;

  async function handleGoogleSignIn() {
    setError("");
    setBusy(true);
    try {
      const signedIn = await signInWithGoogle();
      if (!signedIn.hasProfile) {
        await signOutUser();
        setError("Could not prepare your course account. Please try again or contact the admin.");
      }
    } catch (signInError) {
      console.error("Google sign-in for registration failed:", signInError);
      if (signInError?.code === "permission-denied") {
        try {
          const currentSettings = await getRegistrationSettings();
          setRegistrationSettings(currentSettings);
          if (currentSettings.accepting === false) {
            setError("");
            return;
          }
        } catch (settingsError) {
          console.error("Could not confirm registration availability:", settingsError);
        }
        setError("Google sign-in succeeded, but Firestore denied account setup. Publish the current firestore.rules to the same Firebase project configured for this app, then try again.");
      } else {
        setError(friendlyAuthError(signInError));
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleLegacyGoogleLink() {
    setError("");
    setBusy(true);
    try {
      await linkGoogleToCurrentUser();
      navigate("/complete-profile", { replace: true });
    } catch (linkError) {
      console.error("Google account linking failed:", linkError);
      if (linkError?.code === "auth/credential-already-in-use") {
        await signOutUser();
        navigate("/login", {
          replace: true,
          state: { notice: "That Google account is already registered. Sign in with Google instead." }
        });
      } else {
        setError(friendlyAuthError(linkError));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-stack">
        <InstallAppPrompt />
        <Link to="/" className="auth-back">&larr; Back to home</Link>
        <div className="auth-card">
          <Link to="/" className="brand auth-brand">
            <span className="brand-mark">VC</span>
            <span className="brand-name">VLSI Course Portal</span>
          </Link>
          <h1 className="auth-title">Create your account</h1>
          <p className="auth-sub">Sign in with Google to begin. Your progress is saved so you can continue later.</p>
          <SignupStepper currentStep={1} />

          {error && <div className="notice notice-error">{error}</div>}
          {registrationClosed && (
            <RegistrationPausedNotice message="You cannot start or continue signup while registration is closed." />
          )}

          {!canUseGoogle ? (
            <div className="notice notice-error">
              Google sign-in requires Firebase Authentication. Configure Firebase to enable registration.
              {isDemoMode && " Demo accounts remain available from the sign-in page."}
            </div>
          ) : legacyPhoneUser ? (
            <div>
              <div className="notice notice-amber">
                This is a legacy phone-based account. Link your Google account to continue without SMS verification.
              </div>
              <button type="button" className="btn btn-primary btn-block" onClick={handleLegacyGoogleLink} disabled={busy || registrationSettings === null || registrationClosed}>
                <GoogleIcon /> {busy ? "Linking account…" : "Link Google account"}
              </button>
            </div>
          ) : googleLinked ? (
            <div>
              <div className="notice notice-success">
                Google account connected: {user?.email || currentFirebaseUser?.email}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={() => navigate("/complete-profile")}
                disabled={registrationSettings === null || registrationClosed}
              >
                Continue to profile
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={handleGoogleSignIn}
              disabled={busy || registrationSettings === null || registrationClosed}
            >
              <GoogleIcon /> {busy ? "Connecting…" : registrationClosed ? "Registration is paused" : "Continue with Google"}
            </button>
          )}

          <p className="auth-alt">
            Already registered? <Link to="/login">Sign in</Link>
          </p>
          <p className="hint">
            Enrollment details can only be submitted once. Review them carefully; use the contact
            link in the footer for corrections.
          </p>
        </div>
        <ContactFooter />
      </div>
    </div>
  );
}
