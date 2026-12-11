import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { organization } from "../../config/organization";
import { usePaymentVerified } from "../../components/PaymentGate";
import { internshipStatusLabel, internshipStatusTone } from "../../utils/format";
import { FullPageLoader } from "../../components/FullPageLoader";

export default function StudentDashboard() {
  const { profile } = useAuth();
  const paymentVerified = usePaymentVerified();

  if (!profile) return <FullPageLoader label="Loading your profile…" />;
  if (paymentVerified === null) return <FullPageLoader label="Checking your payment status…" />;

  const status = profile.internship?.status || "registered";
  const registeredAt = profile.registrationSubmittedAt || profile.offerLetter?.issuedAt;
  const cert = profile.internship?.certificate;
  const firstName = String(profile.name || "there").split(" ")[0];
  const feeText = `₹${Number(organization.fee || 0).toLocaleString("en-IN")}`;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Hello, {firstName}</h1>
          <p className="page-sub">Your course registration and documents at a glance.</p>
        </div>
      </div>

      <div className="grid grid-3">
        <div className="stat-card">
          <span className="stat-label">Registration</span>
          <span className="stat-value">{registeredAt ? "Submitted" : "Pending"}</span>
          <p className="hint">
            {registeredAt ? "Your one-time course registration is on file." : "Complete your registration details to continue."}
          </p>
        </div>
        <div className="stat-card">
          <span className="stat-label">Payment</span>
          <span className={`badge badge-${paymentVerified ? "green" : "amber"}`}>
            {paymentVerified ? "Verified" : "Action required"}
          </span>
          <p className="hint">{paymentVerified ? "Your course fee is confirmed." : `Course fee: ${feeText}`}</p>
          {!paymentVerified && (
            <Link className="link-plain" to="/student/payment">Open payment details →</Link>
          )}
        </div>
        <div className="stat-card">
          <span className="stat-label">Course status</span>
          <span className={`badge badge-${internshipStatusTone(status)}`}>
            {internshipStatusLabel(status)}
          </span>
          <p className="hint">{cert ? "Your course certificate has been issued." : "Your certificate is issued after course completion."}</p>
        </div>
      </div>

      {!paymentVerified && (
        <div className="notice notice-amber">
          Complete payment and submit its details for verification. Need help? Use the contact
          link in the footer.
        </div>
      )}

      <div className="grid grid-2">
        <div className="card">
          <h3 className="card-title">Course documents</h3>
          <p className="hint">
            Access your course certificate and NDA information from one place.
          </p>
          <Link className="btn btn-primary btn-sm" to="/student/certificate">
            Open certificate &amp; NDA
          </Link>
        </div>
        <div className="card">
          <h3 className="card-title">Your program</h3>
          <dl className="detail-list">
            <div><dt>Program</dt><dd>{organization.program}</dd></div>
            <div><dt>Organization</dt><dd>{organization.name}</dd></div>
            <div><dt>Duration</dt><dd>{organization.duration}</dd></div>
            <div><dt>Course fee</dt><dd>{feeText}</dd></div>
          </dl>
        </div>
      </div>
      <div className="grid grid-2">
        <div className="card">
          <h3 className="card-title">Assignments</h3>
          <p className="hint">View mentor-assigned work, submit your responses, and check grades.</p>
          <Link className="btn btn-primary btn-sm" to="/student/assignments">Open assignments</Link>
        </div>
        <div className="card">
          <h3 className="card-title">Projects</h3>
          <p className="hint">Submit individual projects and review mentor feedback.</p>
          <Link className="btn btn-primary btn-sm" to="/student/projects">Open projects</Link>
        </div>
      </div>
    </div>
  );
}
