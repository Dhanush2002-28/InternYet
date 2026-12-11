export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

export function normalizeIndianMobileNumber(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return "";
}

export function isValidMobileNumber(value) {
  return /^\+91[6-9]\d{9}$/.test(normalizeIndianMobileNumber(value));
}

export function isNonEmpty(value) {
  return Boolean(value && String(value).trim().length > 0);
}

export function validateStudentProfile(form) {
  if (!isNonEmpty(form.title)) return "Select your title.";
  if (!isNonEmpty(form.name) || form.name.trim().length < 2) return "Enter your full name.";
  if (!isValidEmail(form.email)) return "Enter a valid Google account email address.";
  if (!isValidMobileNumber(form.phone)) {
    return "Enter a valid 10-digit Indian mobile number.";
  }
  if (form.address.trim().length > 250) return "Address must be 250 characters or fewer.";
  if (!isNonEmpty(form.degree)) return "Select your current or highest qualification.";
  if (form.degree === "Other" && !isNonEmpty(form.degreeOther)) {
    return "Enter your current qualification name.";
  }
  if (!isNonEmpty(form.university)) return "Enter your current university or college.";
  if (!isNonEmpty(form.graduationYear)) return "Select your expected or completion year.";
  if (!isNonEmpty(form.scoreType)) return "Select CGPA or percentage for your current result.";
  if (!isValidScore(form.scoreType, form.score)) {
    return form.scoreType === "CGPA"
      ? "Enter a current CGPA from 0 to 10."
      : "Enter a current percentage from 0 to 100.";
  }
  if (form.previousDegree) {
    if (form.previousDegree === "Other" && !isNonEmpty(form.previousDegreeOther)) {
      return "Enter your previous qualification name.";
    }
    if (!isNonEmpty(form.previousUniversity)) return "Enter the previous university or college.";
    if (!isNonEmpty(form.previousGraduationYear)) return "Select the previous completion year.";
    if (!isNonEmpty(form.previousScoreType)) return "Select the previous result type.";
    if (!isValidScore(form.previousScoreType, form.previousScore)) {
      return form.previousScoreType === "CGPA"
        ? "Enter a previous CGPA from 0 to 10."
        : "Enter a previous percentage from 0 to 100.";
    }
    if (Number(form.previousGraduationYear) > Number(form.graduationYear)) {
      return "Previous qualification year cannot be later than your current qualification year.";
    }
  }
  if (form.dob && new Date(`${form.dob}T00:00:00`) > new Date()) {
    return "Date of birth cannot be in the future.";
  }
  return "";
}

function isValidScore(type, value) {
  if (!value || !Number.isFinite(Number(value))) return false;
  const score = Number(value);
  return score >= 0 && score <= (type === "CGPA" ? 10 : 100);
}

export function isHttpsUrl(value) {
  const v = String(value || "").trim();
  if (!/^https:\/\/[^\s]+\.[^\s]+/.test(v)) return false;
  try {
    new URL(v);
    return true;
  } catch {
    return false;
  }
}

export function friendlyAuthError(error) {
  if (error instanceof Error && !error.code) return error.message;
  const code = error?.code || error?.message || "";
  const map = {
    "auth/popup-closed-by-user": "Sign-in was cancelled before completing.",
    "auth/cancelled-popup-request": "Sign-in was cancelled before completing.",
    "auth/popup-hidden-by-user": "The sign-in popup was blocked. Allow pop-ups for this site and try again.",
    "auth/invalid-credential": "Invalid email or password.",
    "auth/wrong-password": "Invalid email or password.",
    "auth/user-not-found": "Invalid email or password.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/email-already-in-use": "An account with this email already exists. Try signing in instead.",
    "auth/invalid-phone-number": "Enter a valid phone number with country code.",
    "auth/invalid-verification-code": "That verification code is incorrect. Check it and try again.",
    "auth/code-expired": "That verification code has expired. Request a new code.",
    "auth/credential-already-in-use": "That Google account is already registered. Sign in with Google instead.",
    "auth/captcha-check-failed": "Phone verification could not confirm this browser. Refresh and try again.",
    "auth/quota-exceeded": "SMS verification is temporarily unavailable. Please try again later.",
    "auth/weak-password": "Password must be at least 8 characters long.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
    "auth/internal-error": "Phone verification failed internally. Check Firebase Phone authentication, allowed SMS regions, and authorized domains before trying again.",
    "auth/unauthorized-domain": "This site is not an authorized Firebase domain. Add its hostname in Firebase Authentication settings.",
    "auth/operation-not-allowed": "This sign-in method is not enabled in Firebase. See the README for setup steps.",
    "auth/google-verification-required": "Sign in with a verified Google account to create a learner profile.",
    "registration/closed": "New account creation is paused. Contact the admin to reopen registrations.",
    "permission-denied": "The portal could not access your profile. Verify the latest Firestore rules are published, then try again or contact the admin.",
    "firestore/permission-denied": "The portal could not access your profile. Verify the latest Firestore rules are published, then try again or contact the admin."
  };
  if (code === "account/deleted") return error.message;
  return map[code] || "Something went wrong. Please try again.";
}