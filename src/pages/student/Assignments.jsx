import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { subscribeAssignments, subscribeAssignmentSubmissions, submitAssignment } from "../../data/store";
import { formatDate } from "../../utils/format";
import { isHttpsUrl } from "../../utils/validators";
import EmptyState from "../../components/EmptyState";
import { FullPageLoader } from "../../components/FullPageLoader";

function AssignmentCard({ assignment, submission, profile }) {
  const [response, setResponse] = useState(submission?.response || "");
  const [submissionUrl, setSubmissionUrl] = useState(submission?.submissionUrl || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const graded = submission?.grade !== null && submission?.grade !== undefined;

  useEffect(() => {
    setResponse(submission?.response || "");
    setSubmissionUrl(submission?.submissionUrl || "");
  }, [submission?.id, submission?.submittedAt]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!response.trim()) {
      setError("Enter your assignment response.");
      return;
    }
    if (submissionUrl && !isHttpsUrl(submissionUrl)) {
      setError("Use a valid HTTPS link for your submission.");
      return;
    }
    setBusy(true);
    try {
      await submitAssignment({
        assignmentId: assignment.id,
        assignmentTitle: assignment.title,
        uid: profile.uid,
        studentName: profile.name,
        response,
        submissionUrl
      });
      setNotice("Assignment submitted.");
    } catch (submitError) {
      setError(submitError.message || "Could not submit this assignment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card">
      <div className="page-head">
        <div>
          <h2 className="card-title">{assignment.title}</h2>
          <p className="hint">
            Assigned by {assignment.createdByName || "Mentor"}
            {assignment.dueDate ? ` · Due ${formatDate(assignment.dueDate)}` : ""}
          </p>
        </div>
        {graded && <span className="badge badge-green">Grade: {submission.grade}/100</span>}
      </div>
      <p>{assignment.description}</p>
      {submission?.feedback && (
        <div className="notice notice-success">Mentor feedback: {submission.feedback}</div>
      )}
      {error && <div className="notice notice-error">{error}</div>}
      {notice && <div className="notice notice-success">{notice}</div>}
      {graded ? (
        <div className="hint">This submission has been graded and is locked.</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor={`assignment-response-${assignment.id}`}>Your response</label>
            <textarea
              id={`assignment-response-${assignment.id}`}
              className="input textarea"
              maxLength={10000}
              rows={5}
              value={response}
              onChange={(event) => setResponse(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor={`assignment-url-${assignment.id}`}>Submission link (optional)</label>
            <input
              id={`assignment-url-${assignment.id}`}
              className="input"
              type="url"
              maxLength={2000}
              placeholder="https://..."
              value={submissionUrl}
              onChange={(event) => setSubmissionUrl(event.target.value)}
            />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "Submitting…" : submission ? "Update submission" : "Submit assignment"}
          </button>
        </form>
      )}
      {submission && <p className="hint">Last submitted {formatDate(submission.submittedAt)}.</p>}
    </article>
  );
}

export default function StudentAssignments() {
  const { profile } = useAuth();
  const [assignments, setAssignments] = useState(null);
  const [submissions, setSubmissions] = useState(null);

  useEffect(() => {
    const stopAssignments = subscribeAssignments(setAssignments);
    const stopSubmissions = subscribeAssignmentSubmissions(profile.uid, setSubmissions);
    return () => {
      stopAssignments();
      stopSubmissions();
    };
  }, [profile.uid]);

  if (!assignments || !submissions) return <FullPageLoader label="Loading assignments…" />;
  const byAssignment = new Map(submissions.map((submission) => [submission.assignmentId, submission]));

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Assignments</h1>
          <p className="page-sub">Complete the common assignments set by your mentor.</p>
        </div>
      </div>
      {assignments.length ? (
        <div className="grid">
          {assignments.map((assignment) => (
            <AssignmentCard
              key={assignment.id}
              assignment={assignment}
              submission={byAssignment.get(assignment.id)}
              profile={profile}
            />
          ))}
        </div>
      ) : (
        <EmptyState title="No assignments yet" hint="Your mentor’s assignments will appear here." />
      )}
      <p className="hint">For help, use the contact link in the footer.</p>
    </div>
  );
}
