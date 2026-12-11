import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  getAdditionalUserInfo,
  linkWithPopup,
  EmailAuthProvider,
  linkWithCredential,
  signOut
} from "firebase/auth";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { auth, db, googleProvider, isFirebaseConfigured } from "../firebase/app";
import * as demo from "./demo";

export const isDemoMode = !isFirebaseConfigured;
export const canUseGoogle = isFirebaseConfigured;

const LOGIN_RATE_KEY = "ip_login_attempts";

function checkClientRateLimit(key, limit, windowMs) {
  const now = Date.now();
  let attempts = [];
  try {
    attempts = JSON.parse(sessionStorage.getItem(key) || "[]");
  } catch {
    attempts = [];
  }
  attempts = attempts.filter((timestamp) => now - timestamp < windowMs);
  if (attempts.length >= limit) return false;
  attempts.push(now);
  sessionStorage.setItem(key, JSON.stringify(attempts));
  return true;
}

function publicUser(firebaseUser) {
  return {
    uid: firebaseUser.uid,
    name: firebaseUser.displayName || "",
    email: normalizeEmail(firebaseUser.email),
    phone: firebaseUser.phoneNumber || "",
    photoURL: firebaseUser.photoURL || null,
    needsPasswordSetup: hasProvider(firebaseUser, "google.com")
      && !hasProvider(firebaseUser, "password")
  };
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function hasProvider(firebaseUser, providerId) {
  return firebaseUser.providerData.some((provider) => provider.providerId === providerId);
}

export async function onAuthChange(callback) {
  if (isDemoMode) {
    await demo.demoSeed();
    demo.demoOnSession((user) => callback(user));
    callback(demo.demoCurrentUser());
    return () => demo.demoOnSession(null);
  }
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback(null);
      return;
    }
    try {
      const hasProfile = await ensureProfile(user);
      if (!hasProfile) {
        callback(null);
        return;
      }
    } catch (err) {
      console.error(
        `Failed to ensure profile while ${err?.profileSetupStage || "checking account access"}:`,
        err
      );
      if (err?.code === "account/deleted") {
        try {
          await signOut(auth);
        } catch (signOutError) {
          console.error("Could not sign out a deleted account:", signOutError);
        }
        callback(null);
        return;
      }
    }
    callback(publicUser(user));
  });
}

async function resolveRole(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!isFirebaseConfigured || !normalizedEmail) return "student";
  const [adminSnap, mentorSnap] = await Promise.allSettled([
    getDoc(doc(db, "adminAllowlist", normalizedEmail)),
    getDoc(doc(db, "approvedMentors", normalizedEmail))
  ]);
  if (adminSnap.status === "fulfilled" && adminSnap.value.exists()) return "admin";
  if (mentorSnap.status === "fulfilled" && mentorSnap.value.exists()) return "mentor";
  return "student";
}

async function ensureProfile(firebaseUser, extra = {}) {
  if (!isFirebaseConfigured) return false;
  const ref = doc(db, "users", firebaseUser.uid);
  let stage = "reading the existing profile";
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      stage = "resolving the account role";
      const role = await resolveRole(firebaseUser.email);
      if (role === "student" && !hasProvider(firebaseUser, "google.com")) return false;
      if (role === "student") {
        stage = "checking whether registrations are open";
        const registration = await getDoc(doc(db, "registration_settings", "settings"));
        if (registration.exists() && registration.data().accepting === false) {
          const error = new Error("New accounts are currently paused. Contact the admin if you need to continue.");
          error.code = "registration/closed";
          throw error;
        }

        stage = "verifying Google account claims";
        const tokenResult = await firebaseUser.getIdTokenResult(true);
        const firebaseClaims = tokenResult.claims.firebase || {};
        const identities = firebaseClaims.identities || {};
        const googleVerified = tokenResult.claims.email_verified === true
          && (
            firebaseClaims.sign_in_provider === "google.com"
            || (Array.isArray(identities["google.com"]) && identities["google.com"].length > 0)
          );
        if (!googleVerified) {
          const error = new Error("Sign in with a verified Google account to create a learner profile.");
          error.code = "auth/google-verification-required";
          throw error;
        }

        const authEmail = String(tokenResult.claims.email || firebaseUser.email || "").trim();
        if (authEmail) {
          stage = "checking whether this email was permanently archived";
          const archivedEmail = await getDoc(doc(db, "deleted_student_emails", authEmail));
          if (archivedEmail.exists()) {
            const error = new Error("This account was permanently deleted. Contact the admin if you need access.");
            error.code = "account/deleted";
            throw error;
          }
        }
      }

      const base = {
        uid: firebaseUser.uid,
        role,
        name: firebaseUser.displayName || extra.name || "",
        email: normalizeEmail(firebaseUser.email),
        phone: firebaseUser.phoneNumber || "",
        photoURL: firebaseUser.photoURL || null,
        createdAt: new Date().toISOString()
      };
      if (role === "student") {
        base.internship = { status: "registered" };
      }
      stage = "creating the profile";
      try {
        await setDoc(ref, base);
      } catch (error) {
        if (error?.code === "permission-denied" && role === "student") {
          console.error("Firestore denied profile creation after preflight checks:", {
            registrationAccepting: true,
            googleProviderLinked: hasProvider(firebaseUser, "google.com"),
            emailVerified: firebaseUser.emailVerified,
            authEmailPresent: Boolean(firebaseUser.email),
            documentKeyMatchesAuthenticatedUid: ref.id === firebaseUser.uid,
            profileKeys: Object.keys(base)
          });
        }
        throw error;
      }
      return true;
    }

    const data = snap.data();
    if (data.accountStatus === "deleted") {
      const error = new Error("This account was permanently deleted. Contact the admin if you need access.");
      error.code = "account/deleted";
      throw error;
    }
    const patch = {};
    if (data.role === "student" && data.accountStatus !== "inactive") {
      if (!data.photoURL && firebaseUser.photoURL) patch.photoURL = firebaseUser.photoURL;
      if (!data.registrationSubmittedAt && !data.offerLetter) {
        if (!data.name && (firebaseUser.displayName || extra.name)) {
          patch.name = firebaseUser.displayName || extra.name;
        }
        if (!data.email && firebaseUser.email) patch.email = normalizeEmail(firebaseUser.email);
        if (!data.phone && firebaseUser.phoneNumber) patch.phone = firebaseUser.phoneNumber;
      }
      if (Object.keys(patch).length > 0) {
        stage = "updating the existing profile";
        await updateDoc(ref, patch);
      }
    }
    return true;
  } catch (error) {
    const contextualError = new Error(error?.message || "Could not set up the account profile.");
    contextualError.code = error?.code;
    contextualError.profileSetupStage = stage;
    contextualError.cause = error;
    throw contextualError;
  }
}

export async function syncCurrentProfile() {
  const firebaseUser = auth?.currentUser;
  if (!firebaseUser) return false;
  await firebaseUser.getIdToken(true);
  return ensureProfile(firebaseUser);
}

export async function refreshCurrentAuthUser() {
  const firebaseUser = auth?.currentUser;
  if (!firebaseUser) return null;
  await firebaseUser.reload();
  return publicUser(firebaseUser);
}

export async function signInWithGoogle() {
  const credential = await signInWithPopup(auth, googleProvider);
  let hasProfile;
  try {
    hasProfile = await ensureProfile(credential.user);
  } catch (error) {
    if (error?.code === "account/deleted") {
      await signOut(auth);
    }
    throw error;
  }
  return {
    ...publicUser(credential.user),
    hasProfile,
    isNewUser: Boolean(getAdditionalUserInfo(credential)?.isNewUser)
  };
}

export async function linkGoogleToCurrentUser() {
  if (!auth?.currentUser) throw new Error("Verify your phone number before linking Google.");
  if (!hasProvider(auth.currentUser, "phone")) {
    throw new Error("Verify your phone number before linking Google.");
  }
  const credential = await linkWithPopup(auth.currentUser, googleProvider);
  if (!credential.user.email || !credential.user.emailVerified) {
    throw new Error("Use a verified Google account to continue.");
  }
  await credential.user.getIdToken(true);
  const profileCreated = await ensureProfile(credential.user);
  if (!profileCreated) throw new Error("Could not create your learner profile. Use the contact link in the footer for help.");
  return publicUser(credential.user);
}

export async function signInWithEmail(email, password) {
  if (!checkClientRateLimit(LOGIN_RATE_KEY, 5, 15 * 60 * 1000)) {
    throw new Error("Too many sign-in attempts. Try again after 15 minutes.");
  }
  if (isDemoMode) {
    const user = await demo.demoSignIn({ email: normalizeEmail(email), password });
    demo.demoEmitSession();
    return user;
  }
  try {
    const credential = await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
    return publicUser(credential.user);
  } catch (error) {
    console.warn("[security] Failed login attempt", {
      email: String(email).trim().toLowerCase(),
      code: error?.code || "unknown"
    });
    throw error;
  }
}

export async function setPasswordForCurrentUser(password) {
  if (isDemoMode || !auth?.currentUser?.email) return;
  const credential = EmailAuthProvider.credential(auth.currentUser.email, password);
  await linkWithCredential(auth.currentUser, credential);
  await auth.currentUser.reload();
}

export async function sendResetPasswordEmail(email) {
  if (isDemoMode) {
    await demo.demoSeed();
    const exists = demo.demoGetAllUsers().some(
      (user) => normalizeEmail(user.email) === normalizeEmail(email)
    );
    if (!exists) throw { code: "auth/user-not-found" };
    return;
  }
  await sendPasswordResetEmail(auth, normalizeEmail(email));
}

export async function signOutUser() {
  if (isDemoMode) {
    demo.demoSignOut();
    demo.demoEmitSession();
    return;
  }
  await signOut(auth);
}