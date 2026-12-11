import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getUsersByRole,
  setRegistrationAccepting,
  subscribeRegistrationSettings
} from "../../data/store";
import EmptyState from "../../components/EmptyState";
import { FullPageLoader } from "../../components/FullPageLoader";
import { formatDate, initials } from "../../utils/format";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [registrationSettings, setRegistrationSettings] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([getUsersByRole("student"), getUsersByRole("mentor")])
      .then(([studentList, mentorList]) => {
        if (active) setStats({ students: studentList, mentors: mentorList });
      })
      .catch((loadError) => {
        console.error("Could not load admin overview:", loadError);
        if (active) setStats({ students: [], mentors: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => subscribeRegistrationSettings(setRegistrationSettings), []);

  if (stats === null || registrationSettings === null) {
    return <FullPageLoader label="Loading overview…" />;
  }

  const accepting = registrationSettings.accepting !== false;
  const recent = [...stats.students]
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
    .slice(0, 5);

  async function handleToggleRegistration() {
    const next = !accepting;
    const prompt = next
      ? "Resume student registrations?"
      : "Stop registrations? This pauses all unfinished signups and payment steps. Saved progress will remain available.";
    if (!window.confirm(prompt)) return;
    setBusy(true);
    setError("");
    try {
      await setRegistrationAccepting(next);
    } catch (toggleError) {
      console.error("Could not update registration status:", toggleError);
      setError("Could not update registration status. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Admin overview</h1>
          <p className="page-sub">Registration, learner records, and course payments.</p>
        </div>
        <Link className="btn btn-primary btn-sm" to="/admin/payment">Payment analytics</Link>
      </div>

      <div className="grid grid-2">
        <div className="stat-card">
          <span className="stat-label">Learners</span>
          <span className="stat-value">{stats.students.length}</span>
          <Link className="link-plain" to="/admin/students">View learner records →</Link>
        </div>
        <div className="stat-card">
          <span className="stat-label">Instructors</span>
          <span className="stat-value">{stats.mentors.length}</span>
          <Link className="link-plain" to="/admin/mentors">Manage instructors →</Link>
        </div>
      </div>

      {error && <div className="notice notice-error">{error}</div>}
      <div className={`card pay-status-card${accepting ? "" : " pay-paused"}`}>
        <div>
          <p className="card-title">Student registration: {accepting ? "Open" : "Stopped"}</p>
          <p className="hint">
            {accepting
              ? "New learners can start signup and complete course registration."
              : "All unfinished signups and payment steps are paused. Saved progress remains available until registrations reopen."}
          </p>
        </div>
        <button
          type="button"
          className={`btn ${accepting ? "btn-ghost" : "btn-primary"} btn-sm`}
          disabled={busy}
          onClick={handleToggleRegistration}
        >
          {accepting ? "Stop registrations" : "Resume registrations"}
        </button>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h3 className="card-title">Recent registrations</h3>
          {recent.length === 0 ? (
            <EmptyState title="No learners yet" hint="New student registrations appear here." />
          ) : (
            <div className="card-list">
              {recent.map((student) => (
                <div className="list-row" key={student.uid}>
                  <span className="avatar sm">
                    {student.photoURL ? <img src={student.photoURL} alt="" /> : initials(student.name)}
                  </span>
                  <div>
                    <div>{[student.title, student.name].filter(Boolean).join(" ")}</div>
                    <div className="cell-sub">{String(student.email || "").toLowerCase()}</div>
                  </div>
                  <span className="hint">{formatDate(student.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <h3 className="card-title">Quick actions</h3>
          <ul className="bullets">
            <li><Link to="/admin/payment">Review payment submissions and analytics</Link></li>
            <li><Link to="/admin/students">Browse learner profiles and issue certificates</Link></li>
            <li><Link to="/admin/users">Review accounts and access roles</Link></li>
          </ul>
        </div>
      </div>
    </div>
  );
}
