import { organization } from "../config/organization";
import { formatDate } from "../utils/format";
import { auth } from "../firebase/app";

function feeText() {
  return `₹${Number(organization.fee || 0).toLocaleString("en-IN")}`;
}

async function dispatch(templateKey, params) {
  if (!auth?.currentUser) {
    throw new Error(`Cannot send "${templateKey}" email without an authenticated user.`);
  }
  try {
    const idToken = await auth.currentUser.getIdToken();
    const response = await fetch("/api/send-email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internyet-client": "1",
        authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ templateKey, params })
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) throw new Error(data?.error || "Email delivery failed.");
    if (!data?.sent) throw new Error("Email service returned an invalid response.");
    return data;
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Email service is unreachable. The email was not sent.");
    }
    throw error;
  }
}

// Sent when a learner submits their one-time course registration.
export function sendRegistrationEmail(profile) {
  return dispatch("registration", {
    email: profile.email || "",
    studentName: profile.name || "",
    organization: organization.name,
    program: organization.program,
    duration: organization.duration,
    contactEmail: organization.email,
    contactPhone: organization.phone,
    registeredAt: formatDate(new Date().toISOString())
  });
}

// Sent when the admin verifies a student's payment.
export function sendPaymentConfirmationEmail(student, submission, verification) {
  return dispatch("paymentConfirmed", {
    email: student.email || submission.email || "",
    studentName: student.name || submission.name || "",
    fee: feeText(),
    organization: organization.name,
    qrSlot: submission.qrSlot,
    payerName: submission.payerName || "",
    payerBank: submission.payerBank || "",
    transactionRef: submission.transactionRef || "",
    verifiedBy: verification?.verifiedBy || "Admin",
    verifiedAt: formatDate(verification?.verifiedAt)
  });
}
