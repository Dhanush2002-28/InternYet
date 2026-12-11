import { getAdminServices } from "../../server/firebaseAdmin.js";
import { invokeWithVercelAdapters } from "../../server/httpAdapter.js";

const PHONE_CHECK_LIMIT = 20;
const PHONE_CHECK_WINDOW_MS = 60 * 1000;
const requestBuckets = new Map();

function httpError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function normalizePhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return "";
}

function isAllowedOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  const configuredOrigins = (process.env.APP_ORIGIN || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (host) {
    configuredOrigins.push(`https://${host}`);
    if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
      configuredOrigins.push(`http://${host}`);
    }
  }
  try {
    const requestOrigin = new URL(origin).origin;
    return configuredOrigins.some((value) => {
      try {
        return new URL(value).origin === requestOrigin;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

function isRateLimited(uid) {
  const now = Date.now();
  const attempts = (requestBuckets.get(uid) || [])
    .filter((timestamp) => now - timestamp < PHONE_CHECK_WINDOW_MS);
  if (attempts.length >= PHONE_CHECK_LIMIT) {
    requestBuckets.set(uid, attempts);
    return true;
  }
  attempts.push(now);
  requestBuckets.set(uid, attempts);
  return false;
}

function phoneFromStoredValue(value) {
  return normalizePhone(value);
}

async function assertPhoneAvailable(db, phone, uid) {
  const [users, archivedStudents, claim] = await Promise.all([
    db.collection("users").get(),
    db.collection("archived_students").get(),
    db.collection("phone_number_claims").doc(phone).get()
  ]);
  const userConflict = users.docs.some((user) =>
    user.id !== uid && phoneFromStoredValue(user.data().phone) === phone
  );
  const archiveConflict = archivedStudents.docs.some((student) =>
    student.data().originalUid !== uid
    && phoneFromStoredValue(student.data().phone) === phone
  );
  const claimConflict = claim.exists && claim.data().uid !== uid;
  const conflictSources = [];
  if (userConflict) conflictSources.push("users");
  if (archiveConflict) conflictSources.push("archived_students");
  if (claimConflict) conflictSources.push("phone_number_claims");
  if (conflictSources.length > 0) {
    const error = httpError(409, "phone/already-in-use", "This mobile number is already registered.");
    error.conflictSources = conflictSources;
    throw error;
  }
}

async function reservePhone(db, uid, phone) {
  const userRef = db.collection("users").doc(uid);
  const ownerRef = db.collection("phone_number_claim_owners").doc(uid);
  const claimRef = db.collection("phone_number_claims").doc(phone);
  const registrationRef = db.collection("registration_settings").doc("settings");

  await db.runTransaction(async (transaction) => {
    const userSnapshot = await transaction.get(userRef);
    const ownerSnapshot = await transaction.get(ownerRef);
    const claimSnapshot = await transaction.get(claimRef);
    const registrationSnapshot = await transaction.get(registrationRef);
    if (!userSnapshot.exists || userSnapshot.data().role !== "student") {
      throw httpError(403, "profile/not-available", "The learner profile is not available.");
    }
    const profile = userSnapshot.data();
    if (profile.accountStatus === "inactive" || profile.accountStatus === "deleted") {
      throw httpError(403, "account/inactive", "This learner account cannot submit a profile.");
    }
    if (registrationSnapshot.exists && registrationSnapshot.data().accepting === false) {
      throw httpError(409, "registration/closed", "New registrations are currently paused.");
    }
    if (profile.registrationSubmittedAt && normalizePhone(profile.phone) !== phone) {
      throw httpError(409, "profile/locked", "Registration details are locked after submission.");
    }
    if (claimSnapshot.exists && claimSnapshot.data().uid !== uid) {
      throw httpError(409, "phone/already-in-use", "This mobile number is already registered.");
    }

    const previousPhone = ownerSnapshot.exists
      ? normalizePhone(ownerSnapshot.data().phone)
      : "";
    let previousClaimSnapshot = null;
    let previousClaimRef = null;
    if (previousPhone && previousPhone !== phone) {
      previousClaimRef = db.collection("phone_number_claims").doc(previousPhone);
      previousClaimSnapshot = await transaction.get(previousClaimRef);
    }

    if (previousClaimSnapshot?.exists && previousClaimSnapshot.data().uid === uid) {
      transaction.delete(previousClaimRef);
    }
    transaction.set(claimRef, {
      uid,
      phone,
      updatedAt: new Date().toISOString()
    });
    transaction.set(ownerRef, {
      uid,
      phone,
      updatedAt: new Date().toISOString()
    });
    transaction.update(userRef, { phone });
  });
}

async function verifyUser(request, auth, db) {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    throw httpError(401, "auth/required", "Sign in to check this mobile number.");
  }
  let decoded;
  try {
    decoded = await auth.verifyIdToken(authorization.slice(7).trim(), true);
  } catch {
    throw httpError(401, "auth/invalid", "Your session is invalid or expired. Sign in again.");
  }
  const profile = await db.collection("users").doc(decoded.uid).get();
  if (
    !profile.exists
    || profile.data().role !== "student"
    || profile.data().accountStatus === "inactive"
    || profile.data().accountStatus === "deleted"
  ) {
    throw httpError(403, "profile/not-available", "A learner profile is required.");
  }
  return decoded.uid;
}

async function handleRequest(request, response) {
  if (request.method === "OPTIONS") {
    response.status(isAllowedOrigin(request) ? 204 : 403).end();
    return;
  }
  if (request.method !== "POST") {
    response.status(405).json({ code: "method/not-allowed", error: "Method not allowed." });
    return;
  }
  if (!isAllowedOrigin(request)) {
    response.status(403).json({ code: "origin/denied", error: "Cross-origin requests are not allowed." });
    return;
  }

  let step = "initialize";
  try {
    step = "initialize-admin";
    const { auth, db } = getAdminServices();
    step = "verify-user";
    const uid = await verifyUser(request, auth, db);
    step = "rate-limit";
    if (isRateLimited(uid)) {
      throw httpError(429, "phone/rate-limited", "Too many number checks. Wait a minute and try again.");
    }

    step = "parse-request";
    let body;
    try {
      body = await request.json();
    } catch {
      throw httpError(400, "request/invalid", "Request body must be valid JSON.");
    }
    const phone = normalizePhone(body?.phone);
    if (!phone || !/^\+91[6-9]\d{9}$/.test(phone)) {
      throw httpError(400, "phone/invalid", "Enter a valid 10-digit Indian mobile number.");
    }

    console.info("[phone-check] request accepted", { reserve: body?.reserve === true });
    step = "check-availability";
    await assertPhoneAvailable(db, phone, uid);
    console.info("[phone-check] availability passed", { reserve: body?.reserve === true });
    if (body?.reserve === true) {
      step = "reserve-phone";
      console.info("[phone-check] reservation started");
      await reservePhone(db, uid, phone);
      console.info("[phone-check] reservation completed");
    }
    step = "send-response";
    response.status(200).json({ available: true, reserved: body?.reserve === true });
    console.info("[phone-check] request completed", { reserved: body?.reserve === true });
  } catch (error) {
    console.error("[phone-check] request failed", {
      step,
      status: error.status || 500,
      code: error.code || "phone/check-failed",
      conflictSources: error.conflictSources || []
    });
    response.status(error.status || 500).json({
      code: error.code || "phone/check-failed",
      error: error.status
        ? error.message
        : "Could not check the mobile number. Please try again or contact the admin."
    });
  }
}

export default function handler(request, response) {
  return invokeWithVercelAdapters(request, response, handleRequest);
}
