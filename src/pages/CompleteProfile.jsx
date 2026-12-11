import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  checkPhoneNumber,
  getRegistrationSettings,
  saveProfile,
  subscribeRegistrationSettings
} from "../data/store";
import { sendRegistrationEmail } from "../services/emailService";
import { organization } from "../config/organization";
import { auth } from "../firebase/app";
import { initials } from "../utils/format";
import {
  isValidMobileNumber,
  normalizeIndianMobileNumber,
  validateStudentProfile
} from "../utils/validators";
import { compressProfileImage } from "../utils/profileImage";
import StudentProfileFields from "../components/StudentProfileFields";
import ThemeToggle from "../components/ThemeToggle";
import SignupStepper from "../components/SignupStepper";
import RegistrationPausedNotice from "../components/RegistrationPausedNotice";

function makeProfileForm(profile, user) {
  return {
    title: profile?.title || "",
    name: profile?.name || user?.name || "",
    phone: normalizeIndianMobileNumber(profile?.phone || user?.phone || ""),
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

function profilePayload(form) {
  return {
    title: form.title,
    name: form.name.trim(),
    phone: normalizeIndianMobileNumber(form.phone),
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
    previousGraduationYear: form.previousGraduationYear ? Number(form.previousGraduationYear) : "",
    previousScoreType: form.previousScoreType,
    previousScore: form.previousScore ? Number(form.previousScore) : ""
  };
}

export default function CompleteProfile() {
  const { user, profile, loading, signOut, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [draftState, setDraftState] = useState("saved");
  const [draftError, setDraftError] = useState("");
  const [registrationSettings, setRegistrationSettings] = useState(null);
  const saveTimer = useRef(null);
  const saveQueue = useRef(Promise.resolve());
  const phoneCheckSequence = useRef(0);
  const [phoneStatus, setPhoneStatus] = useState("");
  const [phoneMessage, setPhoneMessage] = useState("");

  useEffect(() => {
    if (profile && !form) setForm(makeProfileForm(profile, user));
  }, [profile, user, form]);

  useEffect(() => subscribeRegistrationSettings(setRegistrationSettings), []);

  useEffect(() => {
    if (!form || !user?.uid || profile?.registrationSubmittedAt || profile?.offerLetter || busy) return undefined;
    let active = true;
    setDraftState("saving");
    setDraftError("");
    saveTimer.current = window.setTimeout(() => {
      const draft = profilePayload(form);
      saveQueue.current = saveQueue.current
        .catch(() => undefined)
        .then(() => saveProfile(user.uid, draft));
      saveQueue.current.then(
        () => {
          console.info("[profile-draft] saved");
          if (active) setDraftState("saved");
        },
        (saveError) => {
          console.error("[profile-draft] save failed", {
            code: saveError?.code || "unknown",
            message: saveError?.message || "No error message"
          });
          if (active) {
            setDraftState("error");
            setDraftError("Your latest profile changes could not be saved. Check your connection and try again.");
          }
        }
      );
    }, 600);
    return () => {
      active = false;
      window.clearTimeout(saveTimer.current);
    };
  }, [form, user?.uid, profile?.registrationSubmittedAt, profile?.offerLetter, busy]);

  if (loading) {
    return (
      <div className="wizard">
        <div className="wizard-header">
          <div className="brand">
            <span className="brand-mark">VC</span>
            <span className="brand-name">VLSI Course Portal</span>
          </div>
        </div>
        <div className="wizard-body">
          <div className="loader-wrap">
            <div className="loader" />
            <p className="hint">Preparing your profile…</p>
          </div>
        </div>
      </div>
    );
  }
  if (!user || !profile) return <Navigate to="/login" replace />;
  if (profile.registrationSubmittedAt || profile.offerLetter) return <Navigate to="/student" replace />;
  if (!form) return null;

  function update(field, value) {
    if (field === "phone") {
      phoneCheckSequence.current += 1;
      setPhoneStatus("");
      setPhoneMessage("");
    }
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function checkPhoneAvailability() {
    const phone = normalizeIndianMobileNumber(form.phone);
    if (!isValidMobileNumber(phone)) {
      phoneCheckSequence.current += 1;
      setPhoneStatus("invalid");
      setPhoneMessage("Enter a valid 10-digit Indian mobile number.");
      console.info("[phone-check] blur stopped: invalid number format");
      return;
    }

    const sequence = ++phoneCheckSequence.current;
    setPhoneStatus("checking");
    setPhoneMessage("");
    console.info("[phone-check] blur check started");
    try {
      await checkPhoneNumber(phone);
      if (sequence === phoneCheckSequence.current) {
        setPhoneStatus("");
        console.info("[phone-check] blur check completed");
      }
    } catch (phoneError) {
      if (sequence !== phoneCheckSequence.current) return;
      setPhoneStatus(phoneError.code === "phone/already-in-use" ? "taken" : "error");
      console.warn("[phone-check] blur check failed", { code: phoneError.code || "unknown" });
      setPhoneMessage(
        phoneError.code === "phone/already-in-use"
          ? "This number is already registered."
          : phoneError.message || "Could not check this number."
      );
    }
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

  async function handleSignOut() {
    await signOut();
    navigate("/");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    const validationError = validateStudentProfile(form);
    if (validationError) {
      console.warn("[profile-submit] stopped: form validation failed");
      setError(validationError);
      return;
    }

    setBusy(true);
    window.clearTimeout(saveTimer.current);
    let submitStep = "load-registration-settings";
    console.info("[profile-submit] started");
    try {
      const currentSettings = await getRegistrationSettings();
      setRegistrationSettings(currentSettings);
      console.info("[profile-submit] registration settings loaded", {
        accepting: currentSettings.accepting !== false
      });
      if (currentSettings.accepting === false) {
        console.info("[profile-submit] stopped: registration is closed");
        setBusy(false);
        return;
      }
      submitStep = "wait-for-draft-save";
      await saveQueue.current.catch(() => undefined);
      console.info("[profile-submit] draft save queue drained");
      submitStep = "reserve-phone";
      console.info("[profile-submit] phone reservation started");
      await checkPhoneNumber(normalizeIndianMobileNumber(form.phone), { reserve: true });
      console.info("[profile-submit] phone reservation completed");
      if (auth?.currentUser) await auth.currentUser.getIdToken(true);
      const now = new Date().toISOString();
      const studentName = `${form.title} ${form.name.trim()}`.trim();
      submitStep = "save-final-profile";
      console.info("[profile-submit] final profile save started");
      await saveProfile(user.uid, {
        ...profilePayload(form),
        registrationSubmittedAt: now,
        internship: { status: "in-progress" }
      });
      console.info("[profile-submit] final profile save completed");
      submitStep = "send-registration-email";
      try {
        await sendRegistrationEmail({
          name: studentName,
          email: form.email.trim().toLowerCase()
        });
        console.info("[profile-submit] registration email sent");
        setNotice("Registration is complete and a confirmation email was sent.");
      } catch (emailError) {
        console.error("[profile-submit] registration email failed", {
          code: emailError?.code || "unknown",
          message: emailError?.message || "No error message"
        });
        setNotice("Registration is complete, but the confirmation email could not be sent. Use the contact link in the footer.");
      }
      submitStep = "refresh-profile";
      await refreshProfile();
      console.info("[profile-submit] completed");
      window.setTimeout(() => navigate("/student/payment"), 1200);
    } catch (saveError) {
      let errorMessage = "Could not save your profile. Please try again or use the contact link in the footer.";
      if (saveError?.code === "phone/already-in-use") {
        setPhoneStatus("taken");
        setPhoneMessage(saveError.message);
        errorMessage = saveError.message;
      } else if (saveError?.code?.startsWith("phone/") || saveError?.code === "registration/closed") {
        errorMessage = saveError.message;
      }
      if (saveError?.code === "permission-denied") {
        try {
          const currentSettings = await getRegistrationSettings();
          if (currentSettings.accepting === false) {
            setRegistrationSettings(currentSettings);
            setBusy(false);
            return;
          }
        } catch (settingsError) {
          console.error("Could not confirm registration availability:", settingsError);
        }
      }
      setError(errorMessage);
      console.error("[profile-submit] failed", {
        step: submitStep,
        code: saveError?.code || "unknown",
        message: saveError?.message || "No error message"
      });
      setBusy(false);
    }
  }

  return (
    <div className="wizard">
      <header className="wizard-header">
        <div className="brand">
          <span className="brand-mark">VC</span>
          <span className="brand-name">VLSI Course Portal</span>
        </div>
        <div className="wizard-header-right">
          <span className="avatar">{initials(user.name || form.name)}</span>
          <ThemeToggle />
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </header>
      <div className="wizard-body">
        <div className="wizard-grid">
          <div className="card wizard-main">
            <p className="eyebrow">Registration details</p>
            <h1 className="auth-title">Complete your profile</h1>
            <p className="auth-sub">
              Step 2 of 3: enter and review your details. Your draft is saved automatically.
            </p>
            <SignupStepper currentStep={2} />
            {registrationSettings === null && (
              <p className="hint" role="status">Checking registration availability…</p>
            )}
            {registrationSettings?.accepting === false && (
              <RegistrationPausedNotice message="Your profile draft remains saved, but you cannot submit it until registration reopens." />
            )}
            <div className="notice notice-amber">
              Enrollment details can only be submitted once and cannot be edited later. Use the
              contact link in the footer to request a correction.
            </div>

            {error && <div className="notice notice-error">{error}</div>}
            {notice && <div className="notice notice-success">{notice}</div>}
            {draftError && <div className="notice notice-error">{draftError}</div>}
            {!draftError && (
              <p className="hint" role="status">
                {draftState === "saving" ? "Saving profile draft…" : "Profile draft saved."}
              </p>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <fieldset disabled={busy} className="profile-form-fields">
                <StudentProfileFields
                  form={form}
                  onChange={update}
                  onPhotoChange={handlePhotoChange}
                  onPhoneBlur={checkPhoneAvailability}
                  phoneStatus={phoneStatus}
                  phoneMessage={phoneMessage}
                  idPrefix="complete-profile"
                />
              </fieldset>
              <button
                className="btn btn-primary btn-block"
                type="submit"
                disabled={busy || registrationSettings === null || registrationSettings.accepting === false}
              >
                {busy ? "Saving registration…" : "Submit registration"}
              </button>
            </form>
          </div>

          <aside className="card wizard-side">
            <h3 className="card-title">Your program</h3>
            <dl className="detail-list">
              <div><dt>Program</dt><dd>{organization.program}</dd></div>
              <div><dt>Organization</dt><dd>{organization.name}</dd></div>
              <div><dt>Duration</dt><dd>{organization.duration}</dd></div>
              <div><dt>Course fee</dt><dd>₹{Number(organization.fee || 0).toLocaleString("en-IN")}</dd></div>
            </dl>
            <p className="hint">
              Your course registration is recorded after submission. Use the contact link in the
              footer if you need help completing registration.
            </p>
          </aside>
        </div>
      </div>
      <footer className="wizard-footer">
        <Link to="/" className="link-plain">Back to home</Link>
        <a className="link-plain" href={`mailto:${organization.email}`}>Contact admin: {organization.email}</a>
      </footer>
    </div>
  );
}
