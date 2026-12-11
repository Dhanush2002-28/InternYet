import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  createAssignment,
  gradeAssignmentSubmission,
  gradeProjectSubmission,
  subscribeAssignments,
  subscribeAssignmentSubmissions,
  subscribeProjectSubmissions
} from "../../data/store";
import { formatDate } from "../../utils/format";
import EmptyState from "../../components/EmptyState";
import { FullPageLoader } from "../../components/FullPageLoader";

function GradeForm({ item, onGrade, busy }) {
  const [grade, setGrade] = useState(item.grade ?? "");
  const [feedback, setFeedback] = useState(item.feedback || "");
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    const score = Number(grade);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      setError("Enter a grade from 0 to 100.");
      return;
    }
    try {
      await onGrade(item.id, score, feedback);
    } catch (gradeError) {
      setError(gradeError.message || "Could not save this grade.");
    }
  }

  return (
    <form className="form-grid" onSubmit={handleSubmit}>
      {error && <div className="notice notice-error">{error}</div>}
      <div className="field">
        <label htmlFor={`grade-${item.id}`}>Grade (0-100)</label>
        <input
          id={`grade-${item.id}`}
          className="input"
          type="number"
          min="0"
          max="100"
          step="0.1"
          value={grade}
          onChange={(event) => setGrade(event.target.value)}
          required
        />
      </div>
      <div className="field">
        <label htmlFor={`feedback-${item.id}`}>Feedback</label>
        <textarea
          id={`feedback-${item.id}`}
          className="input textarea"
          maxLength={2000}
          rows={2}
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
        />
      </div>
      <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>
        {busy ? "Saving…" : item.grade == null ? "Save grade" : "Update grade"}
      </button>
    </form>
  );
}

export default function MentorAssignments() {
  const { profile } = useAuth();
  const [assignments, setAssignments] = useState(null);
  const [assignmentSubmissions, setAssignmentSubmissions] = useState(null);
  const [projectSubmissions, setProjectSubmissions] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [gradingId, setGradingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const stopAssignments = subscribeAssignments(setAssignments);
    const stopAssignmentSubmissions = subscribeAssignmentSubmissions(null, setAssignmentSubmissions);
    const stopProjectSubmissions = subscribeProjectSubmissions(null, setProjectSubmissions);
    return () => {
      stopAssignments();
      stopAssignmentSubmissions();
      stopProjectSubmissions();
    };
  }, []);

  if (!assignments || !assignmentSubmissions || !projectSubmissions) {
    return <FullPageLoader label="Loading assignments and submissions…" />;
  }

  async function handleCreate(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!title.trim() || !description.trim()) {
      setError("Enter an assignment title and instructions.");
      return;
    }
    setBusy(true);
    try {
      await createAssignment({
        title,
        description,
        dueDate,
        createdBy: profile.uid,
        createdByName: profile.name
      });
      setTitle("");
      setDescription("");
      setDueDate("");
      setNotice("Assignment published for all learners.");
    } catch (createError) {
      setError(createError.message || "Could not publish the assignment.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAssignmentGrade(id, grade, feedback) {
    setGradingId(id);
    try {
      await gradeAssignmentSubmission(id, grade, feedback, profile.uid);
    } finally {
      setGradingId("");
    }
  }

  async function saveProjectGrade(id, grade, feedback) {
    setGradingId(id);
    try {
      await gradeProjectSubmission(id, grade, feedback, profile.uid);
    } finally {
      setGradingId("");
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Assignments &amp; grading</h1>
          <p className="page-sub">Publish common assignments and grade learner submissions.</p>
        </div>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {notice && <div className="notice notice-success">{notice}</div>}
      <section className="card form-card">
        <h2 className="card-title">Create an assignment for all learners</h2>
        <form onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="assignment-title">Assignment title</label>
            <input
              id="assignment-title"
              className="input"
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="assignment-description">Instructions</label>
            <textarea
              id="assignment-description"
              className="input textarea"
              maxLength={5000}
              rows={5}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="assignment-due-date">Due date (optional)</label>
            <input
              id="assignment-due-date"
              className="input"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "Publishing…" : "Publish assignment"}
          </button>
        </form>
      </section>

      <h2 className="section-title">Published assignments</h2>
      {assignments.length ? (
        <div className="grid">
          {assignments.map((assignment) => (
            <article className="card" key={assignment.id}>
              <h3 className="card-title">{assignment.title}</h3>
              <p>{assignment.description}</p>
              <p className="hint">
                {assignment.dueDate ? `Due ${formatDate(assignment.dueDate)}` : "No due date"}
                {" · "}{assignmentSubmissions.filter((submission) => submission.assignmentId === assignment.id).length} submissions
              </p>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No assignments published" hint="Create an assignment for all learners above." />
      )}

      <h2 className="section-title">Assignment submissions</h2>
      {assignmentSubmissions.length ? (
        <div className="grid">
          {assignmentSubmissions.map((submission) => (
            <article className="card" key={submission.id}>
              <h3 className="card-title">{submission.assignmentTitle}</h3>
              <p className="hint">{submission.studentName} · {formatDate(submission.submittedAt)}</p>
              <p>{submission.response}</p>
              {submission.submissionUrl && (
                <p><a href={submission.submissionUrl} target="_blank" rel="noreferrer">Open submission link</a></p>
              )}
              <GradeForm
                item={submission}
                onGrade={saveAssignmentGrade}
                busy={gradingId === submission.id}
              />
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No assignment submissions" hint="Learner submissions will appear here." />
      )}

      <h2 className="section-title">Project submissions</h2>
      {projectSubmissions.length ? (
        <div className="grid">
          {projectSubmissions.map((project) => (
            <article className="card" key={project.id}>
              <h3 className="card-title">{project.title}</h3>
              <p className="hint">{project.studentName} · {formatDate(project.submittedAt)}</p>
              <p>{project.description}</p>
              {project.submissionUrl && (
                <p><a href={project.submissionUrl} target="_blank" rel="noreferrer">Open project link</a></p>
              )}
              <GradeForm
                item={project}
                onGrade={saveProjectGrade}
                busy={gradingId === project.id}
              />
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No project submissions" hint="Learner project submissions will appear here." />
      )}
      <p className="hint">For help, use the contact link in the footer.</p>
    </div>
  );
}
