import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "../firebase/app";
import * as demo from "./demo";
import { newId } from "../utils/format";
import { isValidMobileNumber, normalizeIndianMobileNumber } from "../utils/validators";

function paymentCollection(name) {
  return collection(db, `payment_${name}`);
}

function paymentSubdocument(collectionName, id) {
  return doc(paymentCollection(collectionName), id);
}

function paymentSettingsDocument() {
  return doc(paymentCollection("settings"), "settings");
}

function registrationSettingsDocument() {
  return doc(db, "registration_settings", "settings");
}

function normalizeProfileEmail(profile) {
  if (!profile) return profile;
  return {
    ...profile,
    email: String(profile.email || "").trim().toLowerCase()
  };
}

export async function getProfile(uid) {
  if (!isFirebaseConfigured) return normalizeProfileEmail(demo.demoGetUser(uid));
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? normalizeProfileEmail(snap.data()) : null;
}

export function subscribeProfile(uid, callback) {
  if (!isFirebaseConfigured) {
    return demo.demoSubscribe(
      () => normalizeProfileEmail(demo.demoGetUser(uid)),
      callback
    );
  }
  return onSnapshot(
    doc(db, "users", uid),
    (snap) => callback(snap.exists() ? normalizeProfileEmail(snap.data()) : null),
    (error) => console.error("Could not watch account status:", error)
  );
}

export async function saveProfile(uid, patch) {
  const normalizedPatch = { ...patch };
  if (Object.prototype.hasOwnProperty.call(normalizedPatch, "email")) {
    normalizedPatch.email = String(normalizedPatch.email || "").trim().toLowerCase();
  }
  if (!isFirebaseConfigured) {
    const existing = demo.demoGetUser(uid);
    if (
      (existing?.registrationSubmittedAt || existing?.offerLetter)
      && Object.keys(normalizedPatch).some((key) => key !== "photoURL")
    ) {
      throw new Error("Registration details are locked after submission.");
    }
    demo.demoUpdateUser(uid, normalizedPatch);
    return;
  }
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    if (
      (snap.data().registrationSubmittedAt || snap.data().offerLetter)
      && Object.keys(normalizedPatch).some((key) => key !== "photoURL")
    ) {
      throw new Error("Registration details are locked after submission.");
    }
    await updateDoc(ref, normalizedPatch);
  } else {
    await setDoc(ref, { uid, role: "student", createdAt: new Date().toISOString(), ...normalizedPatch });
  }
}

export async function checkPhoneNumber(phone, { reserve = false } = {}) {
  const normalizedPhone = normalizeIndianMobileNumber(phone);
  console.info("[phone-check] started", { reserve });
  if (!isValidMobileNumber(normalizedPhone)) {
    const error = new Error("Enter a valid 10-digit Indian mobile number.");
    error.code = "phone/invalid";
    console.warn("[phone-check] stopped: invalid number format");
    throw error;
  }
  if (!isFirebaseConfigured) {
    const currentUser = demo.demoCurrentUser();
    if (!currentUser) {
      console.error("[phone-check] stopped: no signed-in demo user");
      throw new Error("Sign in before checking the mobile number.");
    }
    const result = demo.demoCheckPhoneNumber(currentUser.uid, normalizedPhone, reserve);
    console.info("[phone-check] demo result", {
      available: result?.available === true,
      reserved: result?.reserved === true
    });
    return result;
  }
  if (!auth?.currentUser) {
    console.error("[phone-check] stopped: no current Firebase user");
    throw new Error("Sign in before checking the mobile number.");
  }

  let idToken;
  try {
    idToken = await auth.currentUser.getIdToken();
  } catch (error) {
    console.error("[phone-check] failed to obtain Firebase token", { code: error?.code || "unknown" });
    throw error;
  }

  console.info("[phone-check] sending request", { reserve });
  let response;
  try {
    response = await fetch("/api/phone/check", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ phone: normalizedPhone, reserve })
    });
  } catch (error) {
    console.error("[phone-check] request failed before receiving a response", {
      reserve,
      code: error?.code || "network-error"
    });
    throw error;
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  console.info("[phone-check] response received", {
    reserve,
    status: response.status,
    ok: response.ok,
    code: data?.code || null,
    available: data?.available === true,
    reserved: data?.reserved === true
  });
  if (!response.ok) {
    const error = new Error(
      data?.error
      || `The mobile-number check is unavailable (HTTP ${response.status}). Use Vercel locally or contact the admin.`
    );
    error.code = data?.code || "phone/check-failed";
    console.warn("[phone-check] rejected", { reserve, status: response.status, code: error.code });
    throw error;
  }
  if (data?.available !== true || (reserve && data.reserved !== true)) {
    const error = new Error(
      "The mobile-number check service is unavailable. Use Vercel locally or contact the admin."
    );
    error.code = "phone/check-failed";
    console.error("[phone-check] unexpected success response", { reserve });
    throw error;
  }
  return true;
}

function sortNewest(items, field) {
  return items.sort((a, b) => String(b[field] || "").localeCompare(String(a[field] || "")));
}

export async function listAssignments() {
  if (!isFirebaseConfigured) return demo.demoListAssignments();
  const snap = await getDocs(collection(db, "assignments"));
  return sortNewest(snap.docs.map((d) => ({ id: d.id, ...d.data() })), "createdAt");
}

export function subscribeAssignments(callback) {
  if (!isFirebaseConfigured) return demo.demoSubscribe(demo.demoListAssignments, callback);
  return onSnapshot(collection(db, "assignments"), (snap) =>
    callback(sortNewest(snap.docs.map((d) => ({ id: d.id, ...d.data() })), "createdAt"))
  );
}

export async function createAssignment({ title, description, dueDate, createdBy, createdByName }) {
  const assignment = {
    title: String(title || "").trim(),
    description: String(description || "").trim(),
    dueDate: dueDate || "",
    createdBy,
    createdByName: String(createdByName || "Mentor"),
    createdAt: new Date().toISOString()
  };
  if (!isFirebaseConfigured) return demo.demoCreateAssignment(assignment);
  const ref = await addDoc(collection(db, "assignments"), assignment);
  return { id: ref.id, ...assignment };
}

export function subscribeAssignmentSubmissions(uid, callback) {
  if (!isFirebaseConfigured) {
    return demo.demoSubscribe(() => demo.demoListAssignmentSubmissions(uid), callback);
  }
  const submissions = collection(db, "assignment_submissions");
  const source = uid ? query(submissions, where("uid", "==", uid)) : submissions;
  return onSnapshot(source, (snap) =>
    callback(sortNewest(snap.docs.map((d) => ({ id: d.id, ...d.data() })), "submittedAt"))
  );
}

export async function submitAssignment({ assignmentId, assignmentTitle, uid, studentName, response, submissionUrl }) {
  const submission = {
    assignmentId,
    assignmentTitle,
    uid,
    studentName,
    response: String(response || "").trim(),
    submissionUrl: String(submissionUrl || "").trim(),
    submittedAt: new Date().toISOString()
  };
  if (!isFirebaseConfigured) return demo.demoSubmitAssignment(submission);
  const id = `${assignmentId}_${uid}`;
  const ref = doc(db, "assignment_submissions", id);
  await setDoc(ref, {
    ...submission,
    grade: null,
    feedback: ""
  });
  return { id, ...submission };
}

export async function gradeAssignmentSubmission(id, grade, feedback, gradedBy) {
  const grading = {
    grade: Number(grade),
    feedback: String(feedback || "").trim(),
    gradedAt: new Date().toISOString(),
    gradedBy
  };
  if (!isFirebaseConfigured) return demo.demoGradeAssignmentSubmission(id, grading);
  await updateDoc(doc(db, "assignment_submissions", id), grading);
}

export function subscribeProjectSubmissions(uid, callback) {
  if (!isFirebaseConfigured) {
    return demo.demoSubscribe(() => demo.demoListProjectSubmissions(uid), callback);
  }
  const submissions = collection(db, "project_submissions");
  const source = uid ? query(submissions, where("uid", "==", uid)) : submissions;
  return onSnapshot(source, (snap) =>
    callback(sortNewest(snap.docs.map((d) => ({ id: d.id, ...d.data() })), "submittedAt"))
  );
}

export async function submitProject({ uid, studentName, title, description, submissionUrl }) {
  const submission = {
    uid,
    studentName,
    title: String(title || "").trim(),
    description: String(description || "").trim(),
    submissionUrl: String(submissionUrl || "").trim(),
    submittedAt: new Date().toISOString(),
    grade: null,
    feedback: ""
  };
  if (!isFirebaseConfigured) return demo.demoSubmitProject(submission);
  const ref = await addDoc(collection(db, "project_submissions"), submission);
  return { id: ref.id, ...submission };
}

export async function gradeProjectSubmission(id, grade, feedback, gradedBy) {
  const grading = {
    grade: Number(grade),
    feedback: String(feedback || "").trim(),
    gradedAt: new Date().toISOString(),
    gradedBy
  };
  if (!isFirebaseConfigured) return demo.demoGradeProjectSubmission(id, grading);
  await updateDoc(doc(db, "project_submissions", id), grading);
}

export async function getAllUsers() {
  if (!isFirebaseConfigured) {
    return demo.demoGetAllUsers()
      .filter((user) => user.accountStatus !== "deleted")
      .map(normalizeProfileEmail);
  }
  const snap = await getDocs(collection(db, "users"));
  return snap.docs
    .map((d) => normalizeProfileEmail(d.data()))
    .filter((user) => user.accountStatus !== "deleted");
}

export async function getUsersByRole(role) {
  const all = await getAllUsers();
  return all
    .filter((u) => u.role === role)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

export async function updateStudentProfile(uid, patch) {
  const normalizedPatch = { ...patch };
  if (Object.prototype.hasOwnProperty.call(normalizedPatch, "email")) {
    normalizedPatch.email = String(normalizedPatch.email || "").trim().toLowerCase();
  }
  if (!isFirebaseConfigured) {
    demo.demoUpdateUser(uid, normalizedPatch);
    return;
  }
  await updateDoc(doc(db, "users", uid), normalizedPatch);
}

export async function setStudentAccountStatus(uid, accountStatus, updatedBy) {
  const patch = {
    accountStatus,
    accountStatusUpdatedAt: new Date().toISOString(),
    accountStatusUpdatedBy: String(updatedBy || "Admin")
  };
  if (!isFirebaseConfigured) {
    demo.demoUpdateUser(uid, patch);
    return;
  }
  await updateDoc(doc(db, "users", uid), patch);
}

export async function getArchivedStudents() {
  if (!isFirebaseConfigured) return demo.demoGetArchivedStudents();
  const snap = await getDocs(collection(db, "archived_students"));
  return sortNewest(snap.docs.map((item) => item.data()), "archivedAt");
}

export async function getArchivedStudentDetails(uid) {
  if (!isFirebaseConfigured) {
    const archived = demo.demoGetArchivedStudents().find((item) => item.originalUid === uid);
    if (!archived) throw new Error("Archived learner record not found.");
    return archived.records || {};
  }

  const archivePath = ["archived_students", uid];
  const rootRef = doc(db, ...archivePath);
  const rootSnapshot = await getDoc(rootRef);
  if (!rootSnapshot.exists()) throw new Error("Archived learner record not found.");

  async function list(path) {
    const snapshot = await getDocs(collection(db, ...path));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  }

  const [
    assignmentSubmissions,
    projectSubmissions,
    paymentSubmissions,
    paymentVerifications,
    certificates,
    notifications,
    replies,
    conversationDocs,
    postDocs
  ] = await Promise.all([
    list([...archivePath, "assignment_submissions"]),
    list([...archivePath, "project_submissions"]),
    list([...archivePath, "payment_submissions"]),
    list([...archivePath, "payment_verifications"]),
    list([...archivePath, "certificates"]),
    list([...archivePath, "notifications"]),
    list([...archivePath, "replies"]),
    list([...archivePath, "conversations"]),
    list([...archivePath, "posts"])
  ]);
  const conversations = await Promise.all(conversationDocs.map(async (conversation) => ({
    ...conversation,
    messages: await list([...archivePath, "conversations", conversation.id, "messages"])
  })));
  const posts = await Promise.all(postDocs.map(async (post) => ({
    ...post,
    replies: await list([...archivePath, "posts", post.id, "replies"])
  })));

  return {
    assignmentSubmissions,
    projectSubmissions,
    paymentSubmissions,
    paymentVerifications,
    certificates,
    notifications,
    conversations,
    posts,
    replies
  };
}

export async function permanentlyDeleteStudent(uid) {
  if (!isFirebaseConfigured) return demo.demoArchiveStudent(uid);
  if (!auth?.currentUser) throw new Error("An administrator must be signed in.");

  const idToken = await auth.currentUser.getIdToken();
  const response = await fetch("/api/admin/delete-student", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({ uid })
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new Error(
      data?.error
      || `The account deletion service is unavailable (HTTP ${response.status}). Use Vercel locally or deploy the server endpoint.`
    );
  }
  if (data?.deleted !== true) {
    throw new Error("The deletion service returned an invalid response.");
  }
  return data;
}

export async function getClasses() {
  if (!isFirebaseConfigured) return demo.demoGetClasses();
  const snap = await getDocs(collection(db, "classes"));
  return snap.docs.map((d) => d.data());
}

export async function saveClass(data) {
  if (!isFirebaseConfigured) return demo.demoSaveClass(data);
  await setDoc(doc(db, "classes", data.id), data);
  return data;
}

export async function updateClass(id, patch) {
  if (!isFirebaseConfigured) {
    demo.demoUpdateClass(id, patch);
    return;
  }
  await updateDoc(doc(db, "classes", id), patch);
}

export async function deleteClass(id) {
  if (!isFirebaseConfigured) {
    demo.demoDeleteClass(id);
    return;
  }
  await deleteDoc(doc(db, "classes", id));
}

export async function getApprovedMentors() {
  if (!isFirebaseConfigured) return demo.demoGetAllApproved();
  const snap = await getDocs(collection(db, "approvedMentors"));
  return snap.docs.map((d) => ({ email: d.id, ...d.data() }));
}

export async function saveApprovedMentor(email, data) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!isFirebaseConfigured) {
    demo.demoSaveApprovedMentor({ email: normalizedEmail, ...data });
    return;
  }
  await setDoc(doc(db, "approvedMentors", normalizedEmail), data);
}

export async function deleteApprovedMentor(email) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!isFirebaseConfigured) {
    demo.demoDeleteApprovedMentor(normalizedEmail);
    return;
  }
  await deleteDoc(doc(db, "approvedMentors", normalizedEmail));
}

export function normalizeCertificateNumber(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
}

export async function getCertificate(number) {
  const norm = normalizeCertificateNumber(number);
  if (!norm) return null;
  if (!isFirebaseConfigured) return demo.demoGetCertificate(norm);
  const snap = await getDoc(doc(db, "certificates", norm));
  return snap.exists() ? { number: snap.id, ...snap.data() } : null;
}

export async function saveCertificateRecord(entry) {
  if (!isFirebaseConfigured) return demo.demoSaveCertificate(entry);
  await setDoc(doc(db, "certificates", entry.number), entry);
  return entry;
}

export async function revokeCertificateRecord(number) {
  const norm = normalizeCertificateNumber(number);
  if (!isFirebaseConfigured) return demo.demoRevokeCertificate(norm);
  await updateDoc(doc(db, "certificates", norm), {
    status: "revoked",
    revokedAt: new Date().toISOString()
  });
}

export async function issueCertificateForStudent(studentUid, { studentName, program, issuerName, completedAt }) {
  const issuedAt = completedAt || new Date().toISOString();
  if (!isFirebaseConfigured) {
    const number = await demo.demoNextCertificateNumber();
    const certificate = {
      number,
      studentUid,
      studentName,
      program,
      completedAt: issuedAt,
      issuedAt,
      issuerName,
      status: "issued"
    };
    demo.demoUpdateUser(studentUid, {
      internship: {
        status: "completed",
        completedAt: issuedAt,
        certificate: { number, issuedAt, issuerName }
      }
    });
    demo.demoSaveCertificate(certificate);
    return certificate;
  }

  const year = new Date().getFullYear();
  const key = `cert-${year}`;
  const counterRef = doc(db, "counters", key);
  const studentRef = doc(db, "users", studentUid);

  return runTransaction(db, async (transaction) => {
    const counterSnap = await transaction.get(counterRef);
    const studentSnap = await transaction.get(studentRef);
    if (!studentSnap.exists() || studentSnap.data().role !== "student") {
      throw new Error("Student profile not found.");
    }

    let serial = (counterSnap.exists() ? Number(counterSnap.data().value || 0) : 0) + 1;
    let certificateRef = null;
    for (let guard = 0; guard < 100; guard += 1) {
      const candidate = `CERT-${year}-${String(serial + guard).padStart(4, "0")}`;
      const ref = doc(db, "certificates", candidate);
      const existing = await transaction.get(ref);
      if (!existing.exists()) {
        serial += guard;
        certificateRef = ref;
        break;
      }
    }
    if (!certificateRef) throw new Error("Could not allocate a certificate number.");

    const certificate = {
      number: certificateRef.id,
      studentUid,
      studentName,
      program,
      completedAt: issuedAt,
      issuedAt,
      issuerName,
      status: "issued"
    };
    transaction.set(counterRef, { value: serial, updatedAt: issuedAt });
    transaction.update(studentRef, {
      internship: {
        status: "completed",
        completedAt: issuedAt,
        certificate: { number: certificate.number, issuedAt, issuerName }
      }
    });
    transaction.set(certificateRef, certificate);
    return certificate;
  });
}

export async function reopenInternship(studentUid, certificateNumber) {
  const norm = normalizeCertificateNumber(certificateNumber);
  if (!isFirebaseConfigured) {
    demo.demoUpdateUser(studentUid, { internship: { status: "in-progress" } });
    if (norm) demo.demoRevokeCertificate(norm);
    return;
  }

  const studentRef = doc(db, "users", studentUid);
  const certificateRef = norm ? doc(db, "certificates", norm) : null;
  await runTransaction(db, async (transaction) => {
    const studentSnap = await transaction.get(studentRef);
    if (!studentSnap.exists() || studentSnap.data().role !== "student") {
      throw new Error("Student profile not found.");
    }
    const certificateSnap = certificateRef ? await transaction.get(certificateRef) : null;
    transaction.update(studentRef, { internship: { status: "in-progress" } });
    if (certificateRef && certificateSnap?.exists()) {
      transaction.update(certificateRef, {
        status: "revoked",
        revokedAt: new Date().toISOString()
      });
    }
  });
}

function excerpt(text, max = 90) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function makeNotification({ type, title, text, ref, fromUid }) {
  return {
    id: newId("n"),
    type,
    title,
    text: text || "",
    ref: ref || null,
    fromUid: fromUid || null,
    read: false,
    at: new Date().toISOString()
  };
}

// ---------- Community forum ----------

export async function listForumPosts() {
  if (!isFirebaseConfigured) return demo.demoListPosts();
  const snap = await getDocs(query(collection(db, "posts"), orderBy("createdAt", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getForumPost(postId) {
  if (!isFirebaseConfigured) return demo.demoGetPost(postId);
  const snap = await getDoc(doc(db, "posts", postId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function createForumPost({ title, body, author }) {
  const post = {
    title: String(title || "").trim(),
    body: String(body || "").trim(),
    authorUid: author?.uid || "",
    authorName: author?.name || "Student",
    authorRole: author?.role || "student",
    createdAt: new Date().toISOString()
  };
  if (!isFirebaseConfigured) {
    post.id = demo.demoUid("post");
    return demo.demoSavePost(post);
  }
  const ref = await addDoc(collection(db, "posts"), post);
  return { id: ref.id, ...post };
}

export async function listForumReplies(postId) {
  if (!isFirebaseConfigured) return demo.demoListReplies(postId);
  const snap = await getDocs(query(collection(db, "posts", postId, "replies"), orderBy("createdAt")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function createForumReply(postId, { body, author }) {
  const reply = {
    body: String(body || "").trim(),
    authorUid: author?.uid || "",
    authorName: author?.name || "Student",
    authorRole: author?.role || "student",
    createdAt: new Date().toISOString()
  };
  if (!isFirebaseConfigured) {
    reply.id = demo.demoUid("reply");
    demo.demoSaveReply(postId, reply);
  } else {
    const ref = await addDoc(collection(db, "posts", postId, "replies"), reply);
    reply.id = ref.id;
  }
  const post = await getForumPost(postId);
  if (post && post.authorUid && post.authorUid !== reply.authorUid) {
    await sendNotification(post.authorUid, {
      type: "forum",
      title: `${reply.authorName} replied to your discussion`,
      text: post.title,
      ref: { kind: "forum", postId },
      fromUid: reply.authorUid
    }).catch(() => {});
  }
  return reply;
}

export function subscribeForumPosts(callback) {
  if (!isFirebaseConfigured) return demo.demoSubscribe(demo.demoListPosts, callback);
  const q = query(collection(db, "posts"), orderBy("createdAt", "desc"));
  return onSnapshot(q, (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
}

export function subscribeForumReplies(postId, callback) {
  if (!isFirebaseConfigured) return demo.demoSubscribe(() => demo.demoListReplies(postId), callback);
  const q = query(collection(db, "posts", postId, "replies"), orderBy("createdAt"));
  return onSnapshot(q, (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
}

// ---------- One-on-one conversations ----------

export function conversationIdFor(uidA, uidB) {
  const pair = [String(uidA), String(uidB)].sort();
  return `u_${pair.join("__")}`;
}

export function counterpartOf(conv, uid) {
  const otherUid = (conv.participants || []).find((p) => p !== uid);
  if (!otherUid) return null;
  return {
    uid: otherUid,
    name: conv.participantNames?.[otherUid] || "User",
    role: conv.participantRoles?.[otherUid] || "student"
  };
}

export async function listMyConversations(uid) {
  if (!isFirebaseConfigured) return demo.demoListConversations(uid);
  const snap = await getDocs(query(collection(db, "conversations"), where("participants", "array-contains", uid)));
  return sortConversations(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}

function sortConversations(items) {
  return items.sort((a, b) =>
    String(b.lastMessage?.at || b.createdAt || "").localeCompare(String(a.lastMessage?.at || a.createdAt || ""))
  );
}

export async function getOrCreateConversation({ a, b }) {
  const id = conversationIdFor(a.uid, b.uid);
  const conv = {
    id,
    participants: [a.uid, b.uid],
    participantNames: { [a.uid]: a.name || "", [b.uid]: b.name || "" },
    participantRoles: { [a.uid]: a.role || "student", [b.uid]: b.role || "student" },
    createdAt: new Date().toISOString()
  };
  if (!isFirebaseConfigured) {
    const existing = demo.demoGetConversation(id);
    return demo.demoUpsertConversation(existing ? { ...conv, ...existing } : conv);
  }
  await setDoc(doc(db, "conversations", id), conv, { merge: true });
  return conv;
}

export async function listConversationMessages(convId) {
  if (!isFirebaseConfigured) return demo.demoListMessages(convId);
  const snap = await getDocs(query(collection(db, "conversations", convId, "messages"), orderBy("at")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function sendMessage(convId, { fromUid, fromName, body, otherUid }) {
  const text = String(body || "").trim();
  const message = {
    convId,
    fromUid,
    fromName: fromName || "User",
    body: text,
    at: new Date().toISOString()
  };
  if (!isFirebaseConfigured) {
    message.id = demo.demoUid("msg");
    demo.demoAddMessage(convId, message);
    if (otherUid) {
      demo.demoUpdateConversation(convId, {
        lastMessage: { text: excerpt(text, 140), fromUid, at: message.at },
        unread: { [fromUid]: 0, [otherUid]: 1 }
      });
      demo.demoAddNotification(
        otherUid,
        makeNotification({
          type: "chat",
          title: `New message from ${message.fromName}`,
          text: excerpt(text),
          ref: { kind: "chat", convId },
          fromUid
        })
      );
    }
    return message;
  }
  const convRef = doc(db, "conversations", convId);
  const convSnap = await getDoc(convRef);
  const current = convSnap.exists() ? convSnap.data() : {};
  const unread = {
    ...(current.unread || {}),
    [fromUid]: 0,
    [otherUid]: (Number(current.unread?.[otherUid]) || 0) + 1
  };
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "conversations", convId, "messages")), message);
  batch.update(convRef, {
    lastMessage: { text: excerpt(text, 140), fromUid, at: message.at },
    unread
  });
  if (otherUid) {
    const notif = makeNotification({
      type: "chat",
      title: `New message from ${message.fromName}`,
      text: excerpt(text),
      ref: { kind: "chat", convId },
      fromUid
    });
    batch.set(doc(db, "users", otherUid, "notifications", notif.id), notif);
  }
  await batch.commit();
  return message;
}

export async function markConversationRead(convId, uid) {
  if (!isFirebaseConfigured) {
    demo.demoUpdateConversation(convId, { [`unread.${uid}`]: 0 });
    return;
  }
  await updateDoc(doc(db, "conversations", convId), { [`unread.${uid}`]: 0 });
}

export function subscribeConversations(uid, callback) {
  if (!isFirebaseConfigured) return demo.demoSubscribe(() => demo.demoListConversations(uid), callback);
  const q = query(collection(db, "conversations"), where("participants", "array-contains", uid));
  return onSnapshot(q, (snap) => callback(sortConversations(snap.docs.map((d) => ({ id: d.id, ...d.data() })))));
}

export function subscribeConversationMessages(convId, callback) {
  if (!isFirebaseConfigured) return demo.demoSubscribe(() => demo.demoListMessages(convId), callback);
  const q = query(collection(db, "conversations", convId, "messages"), orderBy("at"));
  return onSnapshot(q, (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
}

// ---------- Notifications ----------

export async function listMyNotifications(uid) {
  if (!isFirebaseConfigured) return demo.demoListNotifications(uid).slice(0, 25);
  const snap = await getDocs(query(collection(db, "users", uid, "notifications"), orderBy("at", "desc"), limit(25)));
  return snap.docs.map((d) => d.data());
}

export async function sendNotification(targetUid, payload) {
  if (!targetUid) return null;
  const notif = makeNotification(payload);
  if (!isFirebaseConfigured) {
    demo.demoAddNotification(targetUid, notif);
    return notif;
  }
  await setDoc(doc(db, "users", targetUid, "notifications", notif.id), notif);
  return notif;
}

export async function sendNotificationsToMany(targets, payload) {
  const unique = [...new Set(targets.filter(Boolean))];
  if (!unique.length) return;
  if (!isFirebaseConfigured) {
    unique.forEach((uid) => demo.demoAddNotification(uid, makeNotification(payload)));
    return;
  }
  const batch = writeBatch(db);
  unique.forEach((uid) => {
    const notif = makeNotification(payload);
    batch.set(doc(db, "users", uid, "notifications", notif.id), notif);
  });
  await batch.commit();
}

export async function markNotificationRead(uid, notifId) {
  if (!isFirebaseConfigured) {
    demo.demoMarkNotificationRead(uid, notifId);
    return;
  }
  await updateDoc(doc(db, "users", uid, "notifications", notifId), { read: true });
}

export async function markAllNotificationsRead(uid) {
  if (!isFirebaseConfigured) {
    demo.demoMarkAllNotificationsRead(uid);
    return;
  }
  const items = await listMyNotifications(uid);
  const unread = items.filter((n) => !n.read);
  if (!unread.length) return;
  const batch = writeBatch(db);
  unread.forEach((n) => batch.update(doc(db, "users", uid, "notifications", n.id), { read: true }));
  await batch.commit();
}

export function subscribeMyNotifications(uid, callback) {
  if (!isFirebaseConfigured) return demo.demoSubscribe(() => demo.demoListNotifications(uid).slice(0, 25), callback);
  const q = query(collection(db, "users", uid, "notifications"), orderBy("at", "desc"), limit(25));
  return onSnapshot(q, (snap) => callback(snap.docs.map((d) => d.data())));
}

// ---------- Cross-feature notification triggers ----------

export async function notifyStudentsOfClass(cls, action = "created") {
  const students = await getUsersByRole("student");
  if (!students.length || !cls) return;
  await sendNotificationsToMany(students.map((s) => s.uid), {
    type: "class",
    title: action === "created" ? `New class scheduled: ${cls.title}` : `Class updated: ${cls.title}`,
    text: `${cls.date} at ${cls.time} · ${cls.mentorName || "Mentor"}`,
    ref: { kind: "class", classId: cls.id }
  });
}

// ---------- Fee payment (manual UPI verification) ----------

export async function getPaymentQrcodes() {
  if (!isFirebaseConfigured) return demo.demoGetPaymentQrcodes();
  const snap = await getDocs(paymentCollection("qrcodes"));
  const codes = {};
  snap.docs.forEach((d) => {
    codes[d.id] = d.data();
  });
  return codes;
}

export async function savePaymentQrcode(slot, dataUrl) {
  if (!isFirebaseConfigured) return demo.demoSavePaymentQrcode(slot, dataUrl);
  await setDoc(paymentSubdocument("qrcodes", slot), {
    dataUrl,
    enabled: true,
    updatedAt: new Date().toISOString()
  });
}

export async function setPaymentQrcodeEnabled(slot, enabled) {
  if (!isFirebaseConfigured) return demo.demoSetPaymentQrcodeEnabled(slot, enabled);
  await updateDoc(paymentSubdocument("qrcodes", slot), { enabled: Boolean(enabled) });
}
export async function savePaymentQrcodeUpi(slot, upiId) {
  if (!isFirebaseConfigured) return demo.demoSavePaymentQrcodeUpi(slot, upiId);
  await updateDoc(paymentSubdocument("qrcodes", slot), { upiId: String(upiId || "").trim() });
}

export async function getPaymentSubmission(uid) {
  if (!isFirebaseConfigured) return demo.demoGetPaymentSubmission(uid);
  const snap = await getDoc(paymentSubdocument("submissions", uid));
  return snap.exists() ? snap.data() : null;
}

function paymentSlotList(enabledSlots) {
  const slots = Array.isArray(enabledSlots)
    ? [...new Set(enabledSlots.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))]
    : [];
  return slots.sort((a, b) => a - b);
}

function paymentSlotForStudent(uid, slots) {
  let hash = 0;
  for (const character of String(uid || "")) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return slots[hash % slots.length];
}

export async function createPaymentSubmission(student, enabledSlots) {
  if (!isFirebaseConfigured) return demo.demoCreatePaymentSubmission(student, enabledSlots);
  const slots = paymentSlotList(enabledSlots);
  const now = new Date().toISOString();
  let qrSlot = 0;
  if (slots.length > 0) {
    qrSlot = paymentSlotForStudent(student.uid, slots);
  }
  const submission = {
    uid: student.uid,
    name: student.name || "",
    email: student.email || "",
    qrSlot,
    status: "pending",
    assignedAt: now
  };
  await setDoc(paymentSubdocument("submissions", student.uid), submission);
  return submission;
}

export async function assignPaymentQrSlot(uid, enabledSlots) {
  if (!isFirebaseConfigured) return demo.demoAssignPaymentQrSlot(uid, enabledSlots);
  const slots = paymentSlotList(enabledSlots);
  if (slots.length === 0) return null;
  const qrSlot = paymentSlotForStudent(uid, slots);
  const ref = paymentSubdocument("submissions", uid);
  await updateDoc(ref, { qrSlot, assignedAt: new Date().toISOString() });
  const snap = await getDoc(ref);
  return snap.exists() ? snap.data() : null;
}

export async function savePaymentDraft(uid, { payerName, payerBank, transactionRef, proofUrl }) {
  const draft = {
    payerName: String(payerName || "").trim(),
    payerBank: String(payerBank || "").trim(),
    transactionRef: String(transactionRef || "").trim(),
    proofUrl: String(proofUrl || "")
  };
  if (!isFirebaseConfigured) return demo.demoSavePaymentDraft(uid, draft);
  const ref = paymentSubdocument("submissions", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Payment submission is not ready.");
  if (snap.data().submittedAt) throw new Error("Payment details are locked after submission.");
  await updateDoc(ref, draft);
  return { ...snap.data(), ...draft };
}

export async function submitPaymentDetails(uid, { payerName, payerBank, transactionRef, proofUrl }) {
  if (!isFirebaseConfigured) {
    return demo.demoSubmitPaymentDetails(uid, { payerName, payerBank, transactionRef, proofUrl });
  }
  await updateDoc(paymentSubdocument("submissions", uid), {
    payerName: String(payerName || "").trim(),
    payerBank: String(payerBank || "").trim(),
    transactionRef: String(transactionRef || "").trim(),
    proofUrl: String(proofUrl || ""),
    status: "submitted",
    submittedAt: new Date().toISOString()
  });
}

function sortSubmissions(items) {
  return items.sort((a, b) =>
    String(b.submittedAt || b.assignedAt || "").localeCompare(String(a.submittedAt || a.assignedAt || ""))
  );
}

export async function listPaymentSubmissions() {
  if (!isFirebaseConfigured) return demo.demoListPaymentSubmissions();
  const snap = await getDocs(paymentCollection("submissions"));
  return sortSubmissions(snap.docs.map((d) => d.data()));
}

export async function getPaymentVerification(uid) {
  if (!isFirebaseConfigured) return demo.demoGetPaymentVerification(uid);
  const snap = await getDoc(paymentSubdocument("verifications", uid));
  return snap.exists() ? snap.data() : null;
}

export async function verifyPayment(uid, verifiedBy) {
  if (!isFirebaseConfigured) return demo.demoVerifyPayment(uid, verifiedBy);
  await setDoc(paymentSubdocument("verifications", uid), {
    verified: true,
    verifiedAt: new Date().toISOString(),
    verifiedBy: verifiedBy || "Admin"
  });
}

export function subscribePaymentSubmissions(callback) {
  if (!isFirebaseConfigured) {
    return demo.demoSubscribe(() => demo.demoListPaymentSubmissions(), callback);
  }
  return onSnapshot(paymentCollection("submissions"), (snap) =>
    callback(sortSubmissions(snap.docs.map((d) => d.data())))
  );
}

export function subscribePaymentVerification(uid, callback) {
  if (!isFirebaseConfigured) {
    return demo.demoSubscribe(() => demo.demoGetPaymentVerification(uid), callback);
  }
  return onSnapshot(paymentSubdocument("verifications", uid), (snap) =>
    callback(snap.exists() ? snap.data() : null)
  );
}
export async function getPaymentSettings() {
  if (!isFirebaseConfigured) return demo.demoGetPaymentSettings();
  const snap = await getDoc(paymentSettingsDocument());
  return snap.exists() ? snap.data() : { accepting: true };
}

export async function setPaymentAccepting(accepting) {
  if (!isFirebaseConfigured) return demo.demoSetPaymentAccepting(accepting);
  await setDoc(paymentSettingsDocument(), {
    accepting: Boolean(accepting),
    updatedAt: new Date().toISOString()
  });
}

export function subscribePaymentSettings(callback) {
  if (!isFirebaseConfigured) {
    return demo.demoSubscribe(() => demo.demoGetPaymentSettings(), callback);
  }
  return onSnapshot(paymentSettingsDocument(), (snap) =>
    callback(snap.exists() ? snap.data() : { accepting: true })
  );
}

export async function getRegistrationSettings() {
  if (!isFirebaseConfigured) return demo.demoGetRegistrationSettings();
  const snap = await getDoc(registrationSettingsDocument());
  return snap.exists() ? snap.data() : { accepting: true };
}

export async function setRegistrationAccepting(accepting) {
  if (!isFirebaseConfigured) return demo.demoSetRegistrationAccepting(accepting);
  await setDoc(registrationSettingsDocument(), {
    accepting: Boolean(accepting),
    updatedAt: new Date().toISOString()
  });
}

export function subscribeRegistrationSettings(callback) {
  if (!isFirebaseConfigured) {
    return demo.demoSubscribe(() => demo.demoGetRegistrationSettings(), callback);
  }
  return onSnapshot(registrationSettingsDocument(), (snap) =>
    callback(snap.exists() ? snap.data() : { accepting: true })
  );
}