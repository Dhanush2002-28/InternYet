import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { subscribeProjectSubmissions, submitProject } from "../../data/store";
import { formatDate } from "../../utils/format";
import { isHttpsUrl } from "../../utils/validators";
import EmptyState from "../../components/EmptyState";
import { FullPageLoader } from "../../components/FullPageLoader";

export default function StudentProjects() {
  const { profile } = useAuth();
  const [projects, setProjects] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [submissionUrl, setSubmissionUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => subscribeProjectSubmissions(profile.uid, setProjects), [profile.uid]);

  if (!projects) return <FullPageLoader label="Loading projects…" />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!title.trim() || !description.trim()) {
      setError("Enter a project title and describe your work.");
      return;
    }
    if (submissionUrl && !isHttpsUrl(submissionUrl)) {
      setError("Use a valid HTTPS link for your project.");
      return;
    }
    setBusy(true);
    try {
      await submitProject({
        uid: profile.uid,
        studentName: profile.name,
        title,
        description,
        submissionUrl
      });
      setTitle("");
      setDescription("");
      setSubmissionUrl("");
      setNotice("Project submitted for mentor review.");
    } catch (submitError) {
      setError(submitError.message || "Could not submit your project.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-sub">Submit your individual projects for mentor grading.</p>
        </div>
      </div>
      <div className="card form-card">
        <h2 className="card-title">Submit a project</h2>
        {error && <div className="notice notice-error">{error}</div>}
        {notice && <div className="notice notice-success">{notice}</div>}
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="project-title">Project title</label>
            <input
              id="project-title"
              className="input"
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="project-description">Project details</label>
            <textarea
              id="project-description"
              className="input textarea"
              maxLength={10000}
              rows={5}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="project-url">Project link (optional)</label>
            <input
              id="project-url"
              className="input"
              type="url"
              maxLength={2000}
              placeholder="https://..."
              value={submissionUrl}
              onChange={(event) => setSubmissionUrl(event.target.value)}
            />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "Submitting…" : "Submit project"}
          </button>
        </form>
      </div>
      <h2 className="section-title">My submissions</h2>
      {projects.length ? (
        <div className="grid">
          {projects.map((project) => (
            <article className="card" key={project.id}>
              <div className="page-head">
                <h3 className="card-title">{project.title}</h3>
                <span className={`badge badge-${project.grade == null ? "amber" : "green"}`}>
                  {project.grade == null ? "Awaiting grade" : `Grade: ${project.grade}/100`}
                </span>
              </div>
              <p>{project.description}</p>
              {project.submissionUrl && (
                <p><a href={project.submissionUrl} target="_blank" rel="noreferrer">Open project link</a></p>
              )}
              {project.feedback && <div className="notice notice-success">Mentor feedback: {project.feedback}</div>}
              <p className="hint">Submitted {formatDate(project.submittedAt)}</p>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No projects submitted" hint="Your project submissions and grades will appear here." />
      )}
      <p className="hint">For help, use the contact link in the footer.</p>
    </div>
  );
}
