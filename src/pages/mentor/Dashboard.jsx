import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getUsersByRole } from "../../data/store";
import { FullPageLoader } from "../../components/FullPageLoader";

export default function MentorDashboard() {
  const [students, setStudents] = useState(null);

  useEffect(() => {
    let active = true;
    getUsersByRole("student")
      .then((items) => {
        if (active) setStudents(items);
      })
      .catch((error) => {
        console.error("Could not load learner records:", error);
        if (active) setStudents([]);
      });
    return () => {
      active = false;
    };
  }, []);

  if (students === null) return <FullPageLoader label="Loading learner records…" />;

  const completed = students.filter((student) => student.internship?.status === "completed").length;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Instructor dashboard</h1>
          <p className="page-sub">Review learner registration records and course completion.</p>
        </div>
        <div className="page-actions">
          <Link className="btn btn-ghost btn-sm" to="/mentor/students">View learners</Link>
          <Link className="btn btn-primary btn-sm" to="/mentor/assignments">Assignments &amp; grading</Link>
        </div>
      </div>
      <div className="grid grid-2">
        <div className="stat-card">
          <span className="stat-label">Learners</span>
          <span className="stat-value">{students.length}</span>
          <Link className="link-plain" to="/mentor/students">Open learner records →</Link>
        </div>
        <div className="stat-card">
          <span className="stat-label">Course completions</span>
          <span className="stat-value">{completed}</span>
          <p className="hint">Certificates are issued from the learner record.</p>
        </div>
      </div>
    </div>
  );
}
