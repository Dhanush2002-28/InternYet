import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  getArchivedStudents,
  getArchivedStudentDetails,
  getUsersByRole,
  permanentlyDeleteStudent,
  setStudentAccountStatus,
  updateStudentProfile
} from "../../data/store";
import EmptyState from "../../components/EmptyState";
import { FullPageLoader } from "../../components/FullPageLoader";
import StudentProfileFields from "../../components/StudentProfileFields";
import { compressProfileImage } from "../../utils/profileImage";
import {
  formatDate,
  initials,
  internshipStatusLabel,
  internshipStatusTone
} from "../../utils/format";
import { validateStudentProfile } from "../../utils/validators";

function makeProfileForm(student) {
  return {
    title: student.title || "",
    name: student.name || "",
    phone: student.phone || "",
    email: String(student.email || "").trim().toLowerCase(),
    photoURL: student.photoURL || "",
    dob: student.dob || "",
    address: student.address || "",
    degree: student.degree || "",
    degreeOther: student.degreeOther || "",
    branch: student.branch || "",
    university: student.university || "",
    graduationYear: student.graduationYear ? String(student.graduationYear) : "",
    scoreType: student.scoreType || "",
    score: student.score || "",
    previousDegree: student.previousDegree || "",
    previousDegreeOther: student.previousDegreeOther || "",
    previousBranch: student.previousBranch || "",
    previousUniversity: student.previousUniversity || "",
    previousGraduationYear: student.previousGraduationYear
      ? String(student.previousGraduationYear)
      : "",
    previousScoreType: student.previousScoreType || "",
    previousScore: student.previousScore || ""
  };
}

function profilePatch(form) {
  return {
    title: form.title,
    name: form.name.trim(),
    phone: form.phone.trim(),
    email: form.email.trim().toLowerCase(),
    photoURL: form.photoURL || null,
    dob: form.dob,
    address: form.address.trim(),
    degree: form.degree,
    degreeOther: form.degreeOther.trim(),
    branch: form.branch.trim(),
    university: form.university.trim(),
    graduationYear: form.graduationYear ? Number(form.graduationYear) : "",
    scoreType: form.scoreType,
    score: form.score ? Number(form.score) : "",
    previousDegree: form.previousDegree,
    previousDegreeOther: form.previousDegreeOther.trim(),
    previousBranch: form.previousBranch.trim(),
    previousUniversity: form.previousUniversity.trim(),
    previousGraduationYear: form.previousGraduationYear
      ? Number(form.previousGraduationYear)
      : "",
    previousScoreType: form.previousScoreType,
    previousScore: form.previousScore ? Number(form.previousScore) : ""
  };
}

export default function AdminStudents() {
  const { user } = useAuth();
  const [students, setStudents] = useState(null);
  const [archivedStudents, setArchivedStudents] = useState(null);
  const [archiveError, setArchiveError] = useState("");
  const [archiveDetails, setArchiveDetails] = useState({});
  const [archiveDetailErrors, setArchiveDetailErrors] = useState({});
  const [archiveDetailLoading, setArchiveDetailLoading] = useState({});
  const [view, setView] = useState("active");
  const [query, setQuery] = useState("");
  const [editingStudent, setEditingStudent] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [statusBusyUid, setStatusBusyUid] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    getUsersByRole("student")
      .then((items) => {
        if (active) setStudents(items);
      })
      .catch((loadError) => {
        console.error("Could not load learners:", loadError);
        if (active) {
          setStudents([]);
          setError("Could not load learner records. Please refresh and try again.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    getArchivedStudents()
      .then((items) => {
        if (active) setArchivedStudents(items);
      })
      .catch((loadError) => {
        console.error("Could not load archived learner records:", loadError);
        if (active) {
          setArchivedStudents([]);
          setArchiveError("Could not load archived learner records. Check archive permissions and try again.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (students === null) return <FullPageLoader label="Loading students…" />;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? students.filter(
        (student) =>
          String(student.name || "").toLowerCase().includes(q) ||
          String(student.email || "").toLowerCase().includes(q)
      )
    : students;

  function startEditing(student) {
    setEditingStudent(student);
    setForm(makeProfileForm(student));
    setError("");
    setNotice("");
  }

  function updateField(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handlePhotoChange(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    try {
      updateField("photoURL", await compressProfileImage(file));
    } catch (imageError) {
      setError(imageError.message);
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    const validationError = validateStudentProfile(form);
    if (validationError) {
      setError(validationError);
      return;
    }

    setBusy(true);
    const patch = profilePatch(form);
    try {
      await updateStudentProfile(editingStudent.uid, patch);
      setStudents((current) =>
        current.map((student) =>
          student.uid === editingStudent.uid ? { ...student, ...patch } : student
        )
      );
      setNotice("Learner profile updated.");
      setEditingStudent(null);
      setForm(null);
    } catch (saveError) {
      console.error("Could not update learner profile:", saveError);
      setError("Could not update the learner profile. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAccountStatus(student) {
    const nextStatus = student.accountStatus === "inactive" ? "active" : "inactive";
    const action = nextStatus === "inactive" ? "deactivate" : "reactivate";
    const confirmation = nextStatus === "inactive"
      ? `Deactivate ${student.name || student.email}? Their portal access will stop, but their records will be retained.`
      : `Reactivate ${student.name || student.email}'s portal account?`;
    if (!window.confirm(confirmation)) return;

    setError("");
    setNotice("");
    setStatusBusyUid(student.uid);
    try {
      await setStudentAccountStatus(student.uid, nextStatus, user?.email);
      setStudents((current) =>
        current.map((item) =>
          item.uid === student.uid ? { ...item, accountStatus: nextStatus } : item
        )
      );
      setNotice(`Learner account ${action}d.`);
    } catch (statusError) {
      console.error(`Could not ${action} learner account:`, statusError);
      setError(`Could not ${action} the learner account. Please try again.`);
    } finally {
      setStatusBusyUid("");
    }
  }

  async function handlePermanentDelete(student) {
    const expectedEmail = String(student.email || "").trim().toLowerCase();
    const confirmation = window.prompt(
      `This permanently deletes ${student.name || student.email}'s sign-in and removes their active profile. All related records will be retained in the admin archive.\n\nType ${expectedEmail} to continue.`
    );
    if (confirmation === null) return;
    if (confirmation.trim().toLowerCase() !== expectedEmail) {
      setError("The email did not match. Nothing was deleted.");
      return;
    }
    if (!window.confirm("This action cannot be undone. Permanently delete this learner account?")) return;

    setError("");
    setNotice("");
    setStatusBusyUid(student.uid);
    try {
      await permanentlyDeleteStudent(student.uid);
      setStudents((current) => current.filter((item) => item.uid !== student.uid));
      setNotice("Learner account deleted. Their profile and related records are retained in the archive.");
      try {
        setArchivedStudents(await getArchivedStudents());
      } catch (archiveLoadError) {
        console.error("Could not refresh the learner archive:", archiveLoadError);
        setArchiveError("The learner was deleted, but the archive list could not be refreshed.");
      }
    } catch (deleteError) {
      console.error("Could not permanently delete learner account:", deleteError);
      setError(deleteError.message || "Could not delete the learner account. Please try again.");
    } finally {
      setStatusBusyUid("");
    }
  }

  async function loadArchiveDetails(uid) {
    if (archiveDetails[uid] || archiveDetailLoading[uid]) return;
    setArchiveDetailLoading((current) => ({ ...current, [uid]: true }));
    setArchiveDetailErrors((current) => ({ ...current, [uid]: "" }));
    try {
      const details = await getArchivedStudentDetails(uid);
      setArchiveDetails((current) => ({ ...current, [uid]: details }));
    } catch (detailsError) {
      console.error("Could not load archived learner details:", detailsError);
      setArchiveDetailErrors((current) => ({
        ...current,
        [uid]: "Could not load these archived records. Check archive permissions and try again."
      }));
    } finally {
      setArchiveDetailLoading((current) => ({ ...current, [uid]: false }));
    }
  }

  return (
    <div>
      <div className="row-actions" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={`btn btn-sm ${view === "active" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setView("active")}
        >
          Learners
        </button>
        <button
          type="button"
          className={`btn btn-sm ${view === "archive" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setView("archive")}
        >
          Deleted learner archive ({archivedStudents?.length ?? "…"})
        </button>
      </div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{view === "archive" ? "Deleted learner archive" : "Learners"}</h1>
          <p className="page-sub">
            {view === "archive"
              ? "Archived profiles and related records are visible to admins only."
              : "Edit learner details, deactivate access, or permanently delete an account while retaining its records."}
          </p>
        </div>
        {view === "active" && (
          <input
            className="input search"
            type="search"
            placeholder="Search by name or email…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}
      </div>

      {error && <div className="notice notice-error">{error}</div>}
      {notice && <div className="notice notice-success">{notice}</div>}

      {view === "archive" && (
        <div className="card table-card">
          {archiveError && <div className="notice notice-error">{archiveError}</div>}
          {archivedStudents === null ? (
            <FullPageLoader label="Loading archived learners…" />
          ) : archivedStudents.length === 0 ? (
            <EmptyState title="No archived learners" hint="Permanently deleted learner accounts will appear here." />
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Learner</th>
                  <th>Archived</th>
                  <th>Records retained</th>
                  <th>Record counts</th>
                  <th>Archive contents</th>
                </tr>
              </thead>
              <tbody>
                {archivedStudents.map((student) => (
                  <tr key={student.originalUid || student.uid}>
                    <td>
                      <div>{student.name || "—"}</div>
                      <div className="cell-sub">{student.email || "—"}</div>
                    </td>
                    <td>{formatDate(student.archivedAt)}</td>
                    <td>{Object.values(student.recordCounts || {}).reduce((sum, count) => sum + Number(count || 0), 0)}</td>
                    <td>
                      <details>
                        <summary>View counts</summary>
                        <ul>
                          {Object.entries(student.recordCounts || {}).map(([key, count]) => (
                            <li key={key}>{key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}: {count}</li>
                          ))}
                        </ul>
                      </details>
                    </td>
                    <td>
                      <details
                        onToggle={(event) => {
                          if (event.currentTarget.open) {
                            loadArchiveDetails(student.originalUid || student.uid);
                          }
                        }}
                      >
                        <summary>View records</summary>
                        {archiveDetailLoading[student.originalUid || student.uid] && <p>Loading records…</p>}
                        {archiveDetailErrors[student.originalUid || student.uid] && (
                          <p className="notice notice-error">
                            {archiveDetailErrors[student.originalUid || student.uid]}
                          </p>
                        )}
                        {archiveDetails[student.originalUid || student.uid] && (
                          <pre style={{ maxWidth: 520, maxHeight: 420, overflow: "auto", whiteSpace: "pre-wrap" }}>
                            {JSON.stringify(archiveDetails[student.originalUid || student.uid], null, 2)}
                          </pre>
                        )}
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {view === "active" && (
      <>
      {editingStudent && form && (
        <section className="card">
          <div className="page-head">
            <div>
              <h2 className="card-title">Edit learner profile</h2>
              <p className="hint">
                Google account email is tied to their sign-in and cannot be changed here.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setEditingStudent(null);
                setForm(null);
                setError("");
              }}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
          <form onSubmit={handleSave} noValidate>
            <fieldset disabled={busy} className="profile-form-fields">
              <StudentProfileFields
                form={form}
                onChange={updateField}
                onPhotoChange={handlePhotoChange}
                idPrefix={`admin-student-${editingStudent.uid}`}
              />
            </fieldset>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "Saving changes…" : "Save learner changes"}
            </button>
          </form>
        </section>
      )}

      <div className="card table-card">
        {filtered.length === 0 ? (
          <EmptyState title="No learners found" hint="Try a different search term." />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Learner</th>
                <th>University</th>
                <th>Registration submitted</th>
                <th>Registered</th>
                <th>Course status</th>
                <th>Account</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((student) => {
                const active = student.accountStatus !== "inactive";
                return (
                  <tr key={student.uid}>
                    <td>
                      <div className="cell-name">
                        <span className="avatar sm">
                          {student.photoURL ? <img src={student.photoURL} alt="" /> : initials(student.name)}
                        </span>
                        <div>
                          <div>{student.name}</div>
                          <div className="cell-sub">{student.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>{student.university || "—"}</td>
                    <td>{formatDate(student.registrationSubmittedAt || student.offerLetter?.issuedAt)}</td>
                    <td>{formatDate(student.createdAt)}</td>
                    <td>
                      <span className={`badge badge-${internshipStatusTone(student.internship?.status)}`}>
                        {internshipStatusLabel(student.internship?.status)}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${active ? "green" : "gray"}`}>
                        {active ? "Active" : "Deactivated"}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => startEditing(student)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleAccountStatus(student)}
                          disabled={statusBusyUid === student.uid}
                        >
                          {statusBusyUid === student.uid
                            ? "Updating…"
                            : active ? "Deactivate" : "Reactivate"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handlePermanentDelete(student)}
                          disabled={statusBusyUid === student.uid}
                        >
                          {statusBusyUid === student.uid ? "Deleting…" : "Permanently delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      </>
      )}
    </div>
  );
}
