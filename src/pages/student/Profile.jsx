import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { saveProfile } from "../../data/store";
import { validateStudentProfile } from "../../utils/validators";
import { compressProfileImage } from "../../utils/profileImage";
import StudentProfileFields from "../../components/StudentProfileFields";

function makeProfileForm(profile, user) {
  return {
    title: profile?.title || "",
    name: profile?.name || user?.name || "",
    phone: profile?.phone || user?.phone || "",
    email: String(profile?.email || user?.email || "").trim().toLowerCase(),
    photoURL: profile?.photoURL || user?.photoURL || "",
    dob: profile?.dob || "",
    address: profile?.address || "",
    degree: profile?.degree || "",
    degreeOther: profile?.degreeOther || "",
    branch: profile?.branch || "",
    university: profile?.university || "",
    graduationYear: profile?.graduationYear ? String(profile.graduationYear) : "",
    scoreType: profile?.scoreType || "",
    score: profile?.score || "",
    previousDegree: profile?.previousDegree || "",
    previousDegreeOther: profile?.previousDegreeOther || "",
    previousBranch: profile?.previousBranch || "",
    previousUniversity: profile?.previousUniversity || "",
    previousGraduationYear: profile?.previousGraduationYear ? String(profile.previousGraduationYear) : "",
    previousScoreType: profile?.previousScoreType || "",
    previousScore: profile?.previousScore || ""
  };
}

function profilePatch(form) {
  return {
    title: form.title,
    name: form.name.trim(),
    email: form.email.trim().toLowerCase(),
    phone: form.phone.trim(),
    photoURL: form.photoURL || null,
    dob: form.dob,
    address: form.address.trim(),
    degree: form.degree,
    degreeOther: form.degreeOther.trim(),
    branch: form.branch.trim(),
    university: form.university.trim(),
    graduationYear: Number(form.graduationYear),
    scoreType: form.scoreType,
    score: Number(form.score),
    previousDegree: form.previousDegree,
    previousDegreeOther: form.previousDegreeOther.trim(),
    previousBranch: form.previousBranch.trim(),
    previousUniversity: form.previousUniversity.trim(),
    previousGraduationYear: form.previousGraduationYear ? Number(form.previousGraduationYear) : "",
    previousScoreType: form.previousScoreType,
    previousScore: form.previousScore ? Number(form.previousScore) : ""
  };
}

export default function StudentProfile() {
  const { user, profile, refreshProfile } = useAuth();
  const [form, setForm] = useState(null);
  const [savedPhotoURL, setSavedPhotoURL] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile && !form) {
      const initialForm = makeProfileForm(profile, user);
      setForm(initialForm);
      setSavedPhotoURL(initialForm.photoURL);
    }
  }, [profile, user, form]);

  if (!profile || !form) return null;
  const locked = Boolean(profile.registrationSubmittedAt || profile.offerLetter);

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handlePhotoChange(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    try {
      update("photoURL", await compressProfileImage(file));
    } catch (imageError) {
      setError(imageError.message);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (locked) return;
    const validationError = validateStudentProfile(form);
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    try {
      await saveProfile(user.uid, profilePatch(form));
      await refreshProfile();
      setSavedPhotoURL(form.photoURL);
      setNotice("Profile saved.");
    } catch (err) {
      console.error(err);
      setError("Could not save your profile. Please try again or use the contact link in the footer.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePhoto() {
    if (form.photoURL === savedPhotoURL) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await saveProfile(user.uid, { photoURL: form.photoURL || null });
      await refreshProfile();
      setSavedPhotoURL(form.photoURL);
      setNotice("Profile picture updated.");
    } catch (err) {
      console.error(err);
      setError("Could not update your picture. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">My profile</h1>
          <p className="page-sub">Your details appear on course documents and your certificate.</p>
        </div>
      </div>

      <div className="card form-card">
        {locked && (
          <div className="notice notice-amber">
            Registration details are locked after submission. Use the contact link in the footer
            for corrections. You can still update your profile picture.
          </div>
        )}
        {error && <div className="notice notice-error">{error}</div>}
        {notice && <div className="notice notice-success">{notice}</div>}
        <form onSubmit={handleSubmit} noValidate>
          <StudentProfileFields
            form={form}
            onChange={update}
            onPhotoChange={handlePhotoChange}
            idPrefix="student-profile"
            locked={locked}
          />
          {locked ? (
            <button
              className="btn btn-primary"
              type="button"
              onClick={handleSavePhoto}
              disabled={busy || form.photoURL === savedPhotoURL}
            >
              {busy ? "Saving…" : "Save profile picture"}
            </button>
          ) : (
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save profile"}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
