import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function configurationError(message) {
  const error = new Error(message);
  error.status = 503;
  return error;
}

export function getAdminServices() {
  const rawServiceAccount = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON;
  if (!rawServiceAccount) {
    throw configurationError("Firebase Admin service is not configured.");
  }

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(rawServiceAccount);
  } catch {
    throw configurationError("The Firebase Admin service account configuration is invalid.");
  }

  const configuredProjectId = process.env.FIREBASE_PROJECT_ID;
  const clientProjectId = process.env.VITE_FIREBASE_PROJECT_ID;
  if (configuredProjectId && clientProjectId && configuredProjectId !== clientProjectId) {
    throw configurationError("Firebase Admin and client project IDs must match.");
  }

  const projectId = configuredProjectId || clientProjectId || serviceAccount.project_id;
  if (!serviceAccount.project_id || serviceAccount.project_id !== projectId) {
    throw configurationError("Firebase Admin credentials do not match the configured project.");
  }

  const appName = "internyet-admin-api";
  const app = getApps().find((candidate) => candidate.name === appName)
    || initializeApp({
      credential: cert(serviceAccount),
      projectId
    }, appName);
  return {
    auth: getAuth(app),
    db: getFirestore(app)
  };
}
