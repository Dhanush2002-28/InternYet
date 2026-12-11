import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { subscribePaymentVerification, subscribeRegistrationSettings } from "../data/store";
import { FullPageLoader } from "./FullPageLoader";
import RegistrationPausedNotice from "./RegistrationPausedNotice";

export function usePaymentVerified() {
  const { profile } = useAuth();
  const uid = profile?.role === "student" ? profile.uid : null;
  const [verified, setVerified] = useState(null);

  useEffect(() => {
    if (!uid) {
      setVerified(true);
      return undefined;
    }
    setVerified(null);
    return subscribePaymentVerification(uid, (verification) =>
      setVerified(Boolean(verification))
    );
  }, [uid]);

  return verified;
}

export function StudentStageGate() {
  const { profile } = useAuth();
  const location = useLocation();
  const verified = usePaymentVerified();
  const [registrationSettings, setRegistrationSettings] = useState(null);
  const isPaymentPage = location.pathname === "/student/payment";
  const isRegistrationSubmitted = Boolean(profile?.registrationSubmittedAt || profile?.offerLetter);

  useEffect(() => subscribeRegistrationSettings(setRegistrationSettings), []);

  if (!isRegistrationSubmitted) {
    return <Navigate to="/complete-profile" replace />;
  }
  if (verified === null) return <FullPageLoader label="Checking your payment status…" />;
  if (verified && isPaymentPage) return <Navigate to="/student" replace />;
  if (!verified && registrationSettings === null) {
    return <FullPageLoader label="Checking registration status…" />;
  }
  if (!verified && registrationSettings.accepting === false) {
    return (
      <div className="page-content">
        <section className="card">
          <h1 className="page-title">Registration is paused</h1>
          <RegistrationPausedNotice message="Your submitted details and payment progress are saved. You cannot continue until registration reopens." />
        </section>
      </div>
    );
  }
  if (!verified && !isPaymentPage) return <Navigate to="/student/payment" replace />;
  return <Outlet />;
}

export default function PaymentGate({ children }) {
  const verified = usePaymentVerified();
  if (verified === null) return <FullPageLoader label="Checking your payment status…" />;
  if (!verified) return <Navigate to="/student/payment" replace />;
  return children;
}