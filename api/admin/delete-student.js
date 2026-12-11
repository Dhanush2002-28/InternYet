import { getAdminServices } from "../../server/firebaseAdmin.js";
import { invokeWithVercelAdapters } from "../../server/httpAdapter.js";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isAllowedOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  const allowedOrigins = (process.env.APP_ORIGIN || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (host) {
    allowedOrigins.push(`https://${host}`);
    if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
      allowedOrigins.push(`http://${host}`);
    }
  }
  try {
    const originUrl = new URL(origin);
    return allowedOrigins.some((allowed) => {
      try {
        return new URL(allowed).origin === originUrl.origin;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

async function recursivelyDeleteSnapshots(db, snapshots) {
  const refs = [...new Map(snapshots.map((snapshot) => [snapshot.ref.path, snapshot.ref])).values()];
  for (let offset = 0; offset < refs.length; offset += 20) {
    await Promise.all(refs.slice(offset, offset + 20).map((ref) => db.recursiveDelete(ref)));
  }
}

async function deleteAuthUser(auth, uid) {
  try {
    await auth.deleteUser(uid);
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
  }
}

async function verifyAdministrator(request, auth, db) {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    throw httpError(401, "Authentication is required.");
  }
  let decoded;
  try {
    decoded = await auth.verifyIdToken(authorization.slice(7).trim(), true);
  } catch {
    throw httpError(401, "Your session is invalid or expired. Sign in again.");
  }
  const snapshot = await db.collection("users").doc(decoded.uid).get();
  if (
    !snapshot.exists
    || snapshot.data().role !== "admin"
    || snapshot.data().accountStatus === "inactive"
    || snapshot.data().accountStatus === "deleted"
  ) {
    throw httpError(403, "Only an active admin can delete learner accounts.");
  }
}

async function handleRequest(request, response) {
  if (request.method === "OPTIONS") {
    response.status(isAllowedOrigin(request) ? 204 : 403).end();
    return;
  }
  if (request.method !== "POST") {
    response.status(405).json({ error: "Method not allowed." });
    return;
  }
  if (!isAllowedOrigin(request)) {
    response.status(403).json({ error: "Cross-origin requests are not allowed." });
    return;
  }

  try {
    const { auth, db } = getAdminServices();
    await verifyAdministrator(request, auth, db);
    let body;
    try {
      body = await request.json();
    } catch {
      throw httpError(400, "Request body must be valid JSON.");
    }
    const uid = String(body?.uid || "").trim();
    if (!uid || uid.length > 128 || uid.includes("/")) {
      throw httpError(400, "A valid learner ID is required.");
    }

    const userRef = db.collection("users").doc(uid);
    const archiveRef = db.collection("archived_students").doc(uid);
    const [profileSnapshot, archiveSnapshot] = await Promise.all([
      userRef.get(),
      archiveRef.get()
    ]);
    const liveProfile = profileSnapshot.exists ? profileSnapshot.data() : null;
    const profile = liveProfile && liveProfile.accountStatus !== "deleted"
      ? liveProfile
      : archiveSnapshot.exists
        ? archiveSnapshot.data()
        : liveProfile;
    if (!profile || profile.role !== "student") {
      throw httpError(404, "Learner account not found.");
    }

    let authUser = null;
    try {
      authUser = await auth.getUser(uid);
    } catch (error) {
      if (error.code !== "auth/user-not-found") throw error;
    }
    const emails = new Set([
      normalizeEmail(authUser?.email),
      normalizeEmail(profile.email)
    ].filter(Boolean));
    const emailKeys = new Set([
      String(authUser?.email || "").trim(),
      String(profile.email || "").trim(),
      ...emails
    ].filter(Boolean));

    const relatedUids = new Set([uid]);
    const profileRecords = [profile];
    const relatedArchives = new Map();
    const matchedUsers = [];
    const matchedArchives = [];
    for (const email of emails) {
      const [users, archives] = await Promise.all([
        db.collection("users").where("email", "==", email).get(),
        db.collection("archived_students").where("email", "==", email).get()
      ]);
      matchedUsers.push(...users.docs);
      matchedArchives.push(...archives.docs);
    }

    for (const snapshot of matchedUsers) {
      const data = snapshot.data();
      if (data.role !== "student") continue;
      relatedUids.add(snapshot.id);
      profileRecords.push(data);
    }
    for (const snapshot of matchedArchives) {
      const data = snapshot.data();
      if (data.role !== "student") continue;
      relatedArchives.set(snapshot.ref.path, snapshot);
      const archivedUid = data.originalUid || snapshot.id;
      relatedUids.add(archivedUid);
      profileRecords.push(data);
    }

    for (const relatedUid of relatedUids) {
      const [relatedUser, relatedArchive] = await Promise.all([
        db.collection("users").doc(relatedUid).get(),
        db.collection("archived_students").doc(relatedUid).get()
      ]);
      if (relatedUser.exists && relatedUser.data().role === "student") {
        profileRecords.push(relatedUser.data());
      }
      if (relatedArchive.exists && relatedArchive.data().role === "student") {
        relatedArchives.set(relatedArchive.ref.path, relatedArchive);
        profileRecords.push(relatedArchive.data());
      }
    }

    const queries = [];
    for (const relatedUid of relatedUids) {
      queries.push(
        db.collection("assignment_submissions").where("uid", "==", relatedUid).get(),
        db.collection("project_submissions").where("uid", "==", relatedUid).get(),
        db.collection("certificates").where("studentUid", "==", relatedUid).get(),
        db.collection("conversations").where("participants", "array-contains", relatedUid).get(),
        db.collection("posts").where("authorUid", "==", relatedUid).get(),
        db.collectionGroup("replies").where("authorUid", "==", relatedUid).get(),
        db.collection("phone_number_claims").where("uid", "==", relatedUid).get(),
        db.collection("deleted_student_emails").where("uid", "==", relatedUid).get()
      );
    }
    const querySnapshots = await Promise.all(queries);
    const [assignmentSnapshots, projectSnapshots, certificateSnapshots, conversationSnapshots,
      postSnapshots, replySnapshots, phoneClaimSnapshots, tombstoneSnapshots] = querySnapshots
      .reduce((groups, snapshot, index) => {
        groups[index % 8].push(...snapshot.docs);
        return groups;
      }, Array.from({ length: 8 }, () => []));

    const certificateRefs = new Map();
    for (const snapshot of certificateSnapshots) {
      certificateRefs.set(snapshot.ref.path, snapshot);
    }
    for (const data of profileRecords) {
      const number = data.internship?.certificate?.number;
      if (number) {
        const snapshot = await db.collection("certificates").doc(number).get();
        if (snapshot.exists) certificateRefs.set(snapshot.ref.path, snapshot);
      }
    }

    const directDocuments = [];
    for (const relatedUid of relatedUids) {
      directDocuments.push(
        db.collection("payment_submissions").doc(relatedUid),
        db.collection("payment_verifications").doc(relatedUid),
        db.collection("phone_number_claim_owners").doc(relatedUid)
      );
    }
    for (const emailKey of emailKeys) {
      directDocuments.push(db.collection("deleted_student_emails").doc(emailKey));
    }
    const directSnapshots = await Promise.all(directDocuments.map((ref) => ref.get()));
    const phoneOwnerSnapshots = directSnapshots.filter((snapshot) =>
      snapshot.ref.parent.id === "phone_number_claim_owners"
    );
    const phoneClaimsToDelete = new Map(phoneClaimSnapshots.map((snapshot) => [snapshot.ref.path, snapshot]));
    for (const ownerSnapshot of phoneOwnerSnapshots) {
      const phone = String(ownerSnapshot.data()?.phone || "");
      if (!phone) continue;
      const claimSnapshot = await db.collection("phone_number_claims").doc(phone).get();
      if (claimSnapshot.exists && relatedUids.has(claimSnapshot.data().uid)) {
        phoneClaimsToDelete.set(claimSnapshot.ref.path, claimSnapshot);
      }
    }

    for (const snapshot of directSnapshots) {
      if (snapshot.ref.parent.id !== "deleted_student_emails" || !snapshot.exists) continue;
      if (relatedUids.has(snapshot.data().uid)) tombstoneSnapshots.push(snapshot);
    }

    await Promise.all([...relatedUids].map((relatedUid) => deleteAuthUser(auth, relatedUid)));

    const conversationRoots = new Map(conversationSnapshots.map((snapshot) => [snapshot.ref.path, snapshot]));
    const postRoots = new Map(postSnapshots.map((snapshot) => [snapshot.ref.path, snapshot]));
    await recursivelyDeleteSnapshots(db, replySnapshots);
    await recursivelyDeleteSnapshots(db, [
      ...conversationRoots.values(),
      ...postRoots.values()
    ]);

    const flatDeletes = [
      ...assignmentSnapshots,
      ...projectSnapshots,
      ...certificateRefs.values(),
      ...phoneClaimsToDelete.values(),
      ...tombstoneSnapshots,
      ...directSnapshots.filter((snapshot) =>
        snapshot.exists
        && snapshot.ref.parent.id !== "deleted_student_emails"
        && snapshot.ref.parent.id !== "phone_number_claim_owners"
      )
    ];
    await recursivelyDeleteSnapshots(db, flatDeletes);
    await Promise.all(phoneOwnerSnapshots.map((snapshot) => db.recursiveDelete(snapshot.ref)));
    await recursivelyDeleteSnapshots(db, [...relatedArchives.values()]);
    await Promise.all([...relatedUids].map((relatedUid) =>
      db.recursiveDelete(db.collection("users").doc(relatedUid))
    ));

    response.status(200).json({ deleted: true });
  } catch (error) {
    console.error("Permanent learner deletion failed:", error);
    response.status(error.status || 500).json({
      error: error.status
        ? error.message
        : "Could not complete permanent deletion. Some data may already be removed; check Firebase Auth and Firestore before retrying."
    });
  }
}

export default function handler(request, response) {
  return invokeWithVercelAdapters(request, response, handleRequest);
}
