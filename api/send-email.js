import { invokeWithVercelAdapters } from "../server/httpAdapter.js";

const EMAIL_LIMIT_PER_IP = 30;
const EMAIL_WINDOW_MS = 60 * 60 * 1000;
const emailRateBuckets = new Map();
const ALLOWED_TEMPLATES = new Set(["registration", "paymentConfirmed"]);

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function isEmailRateLimited(request) {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  const ip = forwarded.split(",")[0].trim() || "unknown";
  const now = Date.now();
  const timestamps = (emailRateBuckets.get(ip) || []).filter(
    (timestamp) => now - timestamp < EMAIL_WINDOW_MS
  );
  if (timestamps.length >= EMAIL_LIMIT_PER_IP) {
    emailRateBuckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  emailRateBuckets.set(ip, timestamps);
  return false;
}

async function verifyFirebaseUser(request) {
  const authorization = request.headers.get("authorization") || "";
  const idToken = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : "";
  const apiKey = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  if (!idToken) throw new Error("Authentication is required.");
  if (!apiKey) {
    const error = new Error("Firebase authentication is not configured.");
    error.status = 503;
    throw error;
  }

  const authResponse = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken })
    }
  );
  if (!authResponse.ok) throw new Error("Invalid session.");

  const authData = await authResponse.json();
  const account = authData.users?.[0];
  if (!account) throw new Error("Invalid session.");
  return { uid: account.localId, email: normalizeEmail(account.email) };
}

async function getUserRole(user) {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("Firebase project is not configured.");
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(user.uid)}`,
    { headers: { authorization: `Bearer ${user.idToken}` } }
  );
  if (!response.ok) throw new Error("Unable to verify your account role.");
  const document = await response.json();
  const role = document.fields?.role?.stringValue;
  return role === "admin" || role === "mentor" ? role : "student";
}

function isAllowedRequest(request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin) return true;
  if (request.headers.get("x-internyet-client") !== "1") return false;

  const allowedOrigins = (process.env.APP_ORIGIN || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (host) allowedOrigins.push(`https://${host}`);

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

function templateParams(templateKey, params, recipient) {
  const safe = (value) => escapeHtml(value);
  if (templateKey === "registration") {
    return {
      to_email: recipient,
      student_name: safe(params.studentName),
      organization: safe(params.organization),
      program: safe(params.program),
      duration: safe(params.duration),
      contact_email: safe(params.contactEmail),
      contact_phone: safe(params.contactPhone),
      registered_at: safe(params.registeredAt)
    };
  }
  return {
    to_email: recipient,
    student_name: safe(params.studentName),
    organization: safe(params.organization),
    fee: safe(params.fee),
    qr_slot: safe(params.qrSlot),
    payer_name: safe(params.payerName),
    payer_bank: safe(params.payerBank),
    transaction_ref: safe(params.transactionRef),
    verified_by: safe(params.verifiedBy),
    verified_at: safe(params.verifiedAt)
  };
}

async function handleRequest(request, response) {
  if (request.method === "OPTIONS") {
    if (!isAllowedRequest(request)) {
      response.status(403).json({ error: "Cross-origin requests are not allowed." });
      return;
    }
    response.status(204).end();
    return;
  }
  if (request.method !== "POST") {
    response.status(405).json({ error: "Method not allowed." });
    return;
  }
  if (!isAllowedRequest(request)) {
    response.status(403).json({ error: "Cross-origin requests are not allowed." });
    return;
  }
  if (isEmailRateLimited(request)) {
    response.status(429).json({ error: "Too many email requests. Try again later." });
    return;
  }

  let user;
  try {
    const authorization = request.headers.get("authorization") || "";
    user = await verifyFirebaseUser(request);
    user.idToken = authorization.slice("Bearer ".length).trim();
  } catch (error) {
    response.status(error.status || 401).json({ error: error.message || "Authentication failed." });
    return;
  }

  let body;
  try {
    body = await request.json();
  } catch {
    response.status(400).json({ error: "Request body must be valid JSON." });
    return;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    response.status(400).json({ error: "Request body must be an object." });
    return;
  }

  const templateKey = body.templateKey;
  const params = body.params;
  if (!params || typeof params !== "object" || Array.isArray(params)) {
    response.status(400).json({ error: "Email parameters are required." });
    return;
  }
  const recipient = normalizeEmail(params.email);
  const values = Object.entries(params).map(([, value]) => String(value ?? ""));
  if (values.some((value) => value.length > 2000)) {
    response.status(400).json({ error: "One or more fields are too long." });
    return;
  }
  if (!ALLOWED_TEMPLATES.has(templateKey)) {
    response.status(400).json({ error: "Invalid email template." });
    return;
  }
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    response.status(400).json({ error: "A valid recipient email is required." });
    return;
  }

  let role;
  try {
    role = await getUserRole(user);
  } catch (error) {
    response.status(401).json({ error: error.message || "Unable to verify account role." });
    return;
  }
  if (templateKey === "registration") {
    if (role !== "student" || recipient !== user.email) {
      response.status(403).json({ error: "Not allowed to send this email." });
      return;
    }
  } else if (role !== "admin") {
    response.status(403).json({ error: "Only admins may send payment confirmations." });
    return;
  }

  const serviceId = process.env.EMAILJS_SERVICE_ID;
  const publicKey = process.env.EMAILJS_PUBLIC_KEY;
  const privateKey = process.env.EMAILJS_PRIVATE_KEY;
  const templateId = templateKey === "registration"
    ? process.env.EMAILJS_REGISTRATION_TEMPLATE_ID
    : process.env.EMAILJS_PAYMENT_TEMPLATE_ID;
  if (!serviceId || !publicKey || !privateKey || !templateId) {
    response.status(503).json({ error: "EmailJS delivery is not configured." });
    return;
  }

  try {
    const emailResponse = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        service_id: serviceId,
        template_id: templateId,
        user_id: publicKey,
        accessToken: privateKey,
        template_params: templateParams(templateKey, params, recipient)
      })
    });
    if (!emailResponse.ok) {
      console.error("EmailJS delivery failed with status:", emailResponse.status);
      response.status(emailResponse.status === 429 ? 429 : 502).json({
        error: emailResponse.status === 429
          ? "EmailJS rate limit reached. Try again later."
          : "Email delivery failed."
      });
      return;
    }
    response.status(200).json({ sent: true });
  } catch (error) {
    console.error("EmailJS request failed:", error);
    response.status(502).json({ error: "Email delivery failed." });
  }
}

export default function handler(request, response) {
  return invokeWithVercelAdapters(request, response, handleRequest);
}
