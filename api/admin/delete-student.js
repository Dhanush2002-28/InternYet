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

async function copyDocument(sourceSnapshot, archiveCollection) {
  if (!sourceSnapshot.exists) return false;
  await archiveCollection.doc(sourceSnapshot.id).set(sourceSnapshot.data());
  return true;
}

async function copyQueryResults(querySnapshot, archiveCollection) {
  await Promise.all(querySnapshot.docs.map((snapshot) =>
    archiveCollection.doc(snapshot.id).set(snapshot.data())
  ));
  return querySnapshot.size;
}

async function archiveStudentRecords(db, userRef, archiveRef, profile, uid) {
  const counts = {
    assignmentSubmissions: 0,
    projectSubmissions: 0,
    paymentSubmissions: 0,
    paymentVerifications: 0,
    certificates: 0,
    notifications: 0,
    conversations: 0,
    messages: 0,
    posts: 0,
    replies: 0
  };

  for (const [collectionName, countKey] of [
    ["assignment_submissions", "assignmentSubmissions"],
    ["project_submissions", "projectSubmissions"]
  ]) {
    const snapshots = await db.collection(collectionName).where("uid", "==", uid).get();
    counts[countKey] = await copyQueryResults(
      snapshots,
      archiveRef.collection(collectionName)
    );
  }

  for (const [collectionName, countKey] of [
    ["payment_submissions", "paymentSubmissions"],
    ["payment_verifications", "paymentVerifications"]
  ]) {
    const snapshot = await db.collection(collectionName).doc(uid).get();
    if (await copyDocument(snapshot, archiveRef.collection(collectionName))) {
      counts[countKey] = 1;
    }
  }

  const notifications = await userRef.collection("notifications").get();
  counts.notifications = await copyQueryResults(
    notifications,
    archiveRef.collection("notifications")
  );

  const certificateNumbers = new Set(
    [profile.internship?.certificate?.number].filter(Boolean)
  );
  const linkedCertificates = await db
    .collection("certificates")
    .where("studentUid", "==", uid)
    .get();
  for (const snapshot of linkedCertificates.docs) certificateNumbers.add(snapshot.id);
  for (const number of certificateNumbers) {
    const snapshot = await db.collection("certificates").doc(number).get();
    if (await copyDocument(snapshot, archiveRef.collection("certificates"))) {
      counts.certificates += 1;
    }
  }

  const conversations = await db.collection("conversations")
    .where("participants", "array-contains", uid)
    .get();
  for (const conversation of conversations.docs) {
    const archivedConversation = archiveRef.collection("conversations").doc(conversation.id);
    await archivedConversation.set(conversation.data());
    const messages = await conversation.ref.collection("messages").get();
    counts.conversations += 1;
    counts.messages += await copyQueryResults(messages, archivedConversation.collection("messages"));
  }

  const posts = await db.collection("posts").where("authorUid", "==", uid).get();
  const authoredPostIds = new Set(posts.docs.map((post) => post.id));
  for (const post of posts.docs) {
    const archivedPost = archiveRef.collection("posts").doc(post.id);
    await archivedPost.set(post.data());
    const replies = await post.ref.collection("replies").get();
    counts.replies += await copyQueryResults(replies, archivedPost.collection("replies"));
    counts.posts += 1;
  }

  const authoredReplies = await db.collectionGroup("replies")
    .where("authorUid", "==", uid)
    .get();
  for (const reply of authoredReplies.docs) {
    const postId = reply.ref.parent.parent?.id;
    if (postId && authoredPostIds.has(postId)) continue;
    await archiveRef.collection("replies").doc(`${postId || "unknown"}_${reply.id}`).set({
      ...reply.data(),
      postId: postId || ""
    });
    counts.replies += 1;
  }

  return counts;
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
  return { uid: decoded.uid, email: normalizeEmail(decoded.email) };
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
    const administrator = await verifyAdministrator(request, auth, db);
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
    if (
      liveProfile?.accountStatus === "deleted"
      && archiveSnapshot.data()?.archiveStatus === "complete"
    ) {
      response.status(200).json({
        deleted: true,
        recordCounts: archiveSnapshot.data().recordCounts || {}
      });
      return;
    }

    const profile = liveProfile && liveProfile.accountStatus !== "deleted"
      ? liveProfile
      : archiveSnapshot.exists
        ? archiveSnapshot.data()
        : null;
    if (!profile || profile.role !== "student") {
      throw httpError(404, "Learner account not found.");
    }

    let authUser = null;
    try {
      authUser = await auth.getUser(uid);
    } catch (error) {
      if (error.code !== "auth/user-not-found" || !archiveSnapshot.exists) throw error;
    }
    const authEmail = String(authUser?.email || profile.email || "").trim();
    const email = normalizeEmail(authEmail);
    if (!email) throw httpError(409, "The learner has no account email to protect from re-registration.");

    const archivedAt = archiveSnapshot.data()?.archivedAt || new Date().toISOString();
    await archiveRef.set({
      ...profile,
      originalUid: uid,
      archivedAt: archiveSnapshot.exists ? archiveSnapshot.data().archivedAt : archivedAt,
      archivedBy: archiveSnapshot.exists ? archiveSnapshot.data().archivedBy : administrator.email,
      archiveStatus: "archiving"
    });
    const recordCounts = await archiveStudentRecords(db, userRef, archiveRef, profile, uid);
    await archiveRef.update({ recordCounts });

    const tombstoneEmails = [...new Set([email, authEmail])];
    await Promise.all(tombstoneEmails.map((emailKey) =>
      db.collection("deleted_student_emails").doc(emailKey).set({
        email,
        uid,
        archivedAt,
        archivedBy: administrator.email,
        archivePath: archiveRef.path
      })
    ));
    await deleteAuthUser(auth, uid);

    await db.recursiveDelete(userRef);
    await userRef.set({
      uid,
      role: "student",
      accountStatus: "deleted",
      deletedAt: archivedAt,
      deletedBy: administrator.email
    });
    await archiveRef.update({
      archiveStatus: "complete",
      archivedAt,
      archivedBy: administrator.email
    });
    response.status(200).json({ deleted: true, recordCounts });
  } catch (error) {
    console.error("Permanent learner deletion failed:", error);
    response.status(error.status || 500).json({
      error: error.status
        ? error.message
        : "Could not complete permanent deletion. Check the archive before retrying or contact support."
    });
  }
}

export default function handler(request, response) {
  return invokeWithVercelAdapters(request, response, handleRequest);
}
