import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { organization } from "../../config/organization";
import {
  assignPaymentQrSlot,
  createPaymentSubmission,
  getPaymentQrcodes,
  getPaymentSubmission,
  savePaymentDraft,
  submitPaymentDetails,
  subscribePaymentSettings,
  subscribePaymentVerification
} from "../../data/store";
import EmptyState from "../../components/EmptyState";
import { FullPageLoader } from "../../components/FullPageLoader";
import SignupStepper from "../../components/SignupStepper";
import { formatDate } from "../../utils/format";
import { isNonEmpty } from "../../utils/validators";

const ACCEPTED_PROOF_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

async function readProofImage(file, maxSide = 1280) {
  const rawUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
  const image = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onerror = () => reject(new Error("decode failed"));
    el.onload = () => resolve(el);
    el.src = rawUrl;
  });
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  let currentWidth = width;
  let currentHeight = height;
  for (const quality of [0.72, 0.62, 0.52, 0.42]) {
    canvas.width = currentWidth;
    canvas.height = currentHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not process the screenshot.");
    context.drawImage(image, 0, 0, currentWidth, currentHeight);
    const result = canvas.toDataURL("image/jpeg", quality);
    if (result.length <= 950000) return result;
    currentWidth = Math.max(1, Math.round(currentWidth * 0.8));
    currentHeight = Math.max(1, Math.round(currentHeight * 0.8));
  }
  throw new Error("Screenshot is too large to save. Please choose a simpler image.");
}

export default function StudentPayment() {
  const { profile } = useAuth();
  const [qrCodes, setQrCodes] = useState(null);
  const [settings, setSettings] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [verification, setVerification] = useState(null);
  const [view, setView] = useState(null);
  const [isMobileDevice, setIsMobileDevice] = useState(() => {
    if (typeof navigator !== "undefined" && typeof navigator.userAgentData?.mobile === "boolean") {
      return navigator.userAgentData.mobile;
    }
    return typeof window !== "undefined"
      && window.matchMedia("(max-width: 768px) and (pointer: coarse)").matches;
  });
  const [payerName, setPayerName] = useState("");
  const [payerBank, setPayerBank] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draftState, setDraftState] = useState("saved");
  const [draftError, setDraftError] = useState("");
  const draftTimer = useRef(null);
  const draftQueue = useRef(Promise.resolve());

  useEffect(() => {
    return subscribePaymentSettings(setSettings);
  }, []);

  useEffect(() => {
    if (!profile?.uid || !settings) return undefined;
    let active = true;
    (async () => {
      try {
        const codes = await getPaymentQrcodes();
        if (!active) return;
        setQrCodes(codes);
        const enabledSlots = Object.keys(codes)
          .filter((id) => codes[id] && codes[id].enabled !== false)
          .map((id) => Number(String(id).replace("qr-", "")));
        const existing = await getPaymentSubmission(profile.uid);
        if (!active) return;
        if (existing && (existing.qrSlot || existing.submittedAt || settings.accepting === false)) {
          setSubmission(existing);
          return;
        }
        if (!existing && settings.accepting === false) {
          setSubmission({
            uid: profile.uid,
            name: profile.name || "",
            email: profile.email || "",
            qrSlot: 0,
            status: "pending"
          });
          return;
        }
        const next = existing
          ? await assignPaymentQrSlot(profile.uid, enabledSlots)
          : await createPaymentSubmission(profile, enabledSlots);
        if (active) setSubmission(next || existing || null);
      } catch (err) {
        console.error(err);
        if (active) setLoadError("Could not load payment details. Refresh the page or contact the admin.");
      }
    })();
    return () => {
      active = false;
    };
  }, [profile?.uid, settings?.accepting]);

  useEffect(() => {
    if (!submission) return;
    setPayerName(submission.payerName || "");
    setPayerBank(submission.payerBank || "");
    setTransactionRef(submission.transactionRef || "");
    setProofUrl(submission.proofUrl || "");
  }, [submission?.uid]);

  useEffect(() => {
    if (!submission || !settings || !profile?.uid || submission.status === "submitted" || settings.accepting === false) {
      return undefined;
    }
    let active = true;
    setDraftState("saving");
    setDraftError("");
    draftTimer.current = window.setTimeout(() => {
      const draft = { payerName, payerBank, transactionRef, proofUrl };
      draftQueue.current = draftQueue.current
        .catch(() => undefined)
        .then(() => savePaymentDraft(profile.uid, draft));
      draftQueue.current.then(
        () => {
          if (active) setDraftState("saved");
        },
        (saveError) => {
          console.error("Payment draft could not be saved:", saveError);
          if (active) {
            setDraftState("error");
            setDraftError("Your latest payment details could not be saved. Check your connection and try again.");
          }
        }
      );
    }, 500);
    return () => {
      active = false;
      window.clearTimeout(draftTimer.current);
    };
  }, [submission, profile?.uid, settings, payerName, payerBank, transactionRef, proofUrl]);

  useEffect(() => {
    if (!profile?.uid) return undefined;
    return subscribePaymentVerification(profile.uid, setVerification);
  }, [profile?.uid]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 768px) and (pointer: coarse)");
    const updateDevice = () => {
      const mobile = typeof navigator.userAgentData?.mobile === "boolean"
        ? navigator.userAgentData.mobile
        : media.matches;
      setIsMobileDevice(mobile);
    };
    media.addEventListener("change", updateDevice);
    return () => media.removeEventListener("change", updateDevice);
  }, []);

  function handleProofFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    if (!ACCEPTED_PROOF_TYPES.includes(file.type)) {
      setError("Please upload a PNG, JPEG or WebP screenshot.");
      return;
    }
    if (file.size > MAX_PROOF_BYTES) {
      setError("Screenshot must be 5 MB or smaller.");
      return;
    }
    readProofImage(file)
      .then(setProofUrl)
      .catch((imageError) => setError(imageError.message || "Could not read that image. Please try again (PNG or JPEG)."));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (!isNonEmpty(payerName)) {
      setError("Please enter the name on the account you paid from.");
      return;
    }
    if (payerName.trim().length > 120) {
      setError("Account holder name must be 120 characters or fewer.");
      return;
    }
    if (!isNonEmpty(payerBank)) {
      setError("Please enter the bank name.");
      return;
    }
    if (payerBank.trim().length > 120) {
      setError("Bank or UPI app name must be 120 characters or fewer.");
      return;
    }
    if (!/^\d{4}$/.test(transactionRef.trim())) {
      setError("Transaction ID should be the last 4 digits (numbers only).");
      return;
    }
    if (!proofUrl) {
      setError("Please upload your payment screenshot.");
      return;
    }
    window.clearTimeout(draftTimer.current);
    setBusy(true);
    try {
      await draftQueue.current.catch(() => undefined);
      const updated = await submitPaymentDetails(profile.uid, {
        payerName,
        payerBank,
        transactionRef,
        proofUrl
      });
      setSubmission(
        updated || {
          ...submission,
          payerName: payerName.trim(),
          payerBank: payerBank.trim(),
          transactionRef: transactionRef.trim(),
          proofUrl,
          status: "submitted"
        }
      );
      setProofUrl("");
    } catch (err) {
      console.error(err);
      setError("Could not submit. Please try again.");
    }
    setBusy(false);
  }

  if (loadError) {
    return <div className="notice notice-error">{loadError}</div>;
  }
  if (qrCodes === null || settings === null || submission === null) {
    return <FullPageLoader label="Loading payment…" />;
  }

  const myQr = qrCodes[`qr-${submission.qrSlot}`];
  const feeText = `₹${Number(organization.fee || 0).toLocaleString("en-IN")}`;
  const accepting = settings.accepting !== false;
  const upiId = myQr?.upiId || "";
  const effectiveView = view || (isMobileDevice && upiId ? "pay" : "qr");
  const upiHref = upiId
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(organization.name)}&am=${organization.fee}&cu=INR&tn=${encodeURIComponent(`VLSI course fee - ${profile?.name || "student"}`)}`
    : "";

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Pay your course fee</h1>
          <p className="page-sub">
            Pay {feeText} via UPI to the QR assigned to you, then submit your payment details with a
            screenshot for verification.
          </p>
        </div>
        {verification && <span className="badge badge-green">Payment verified</span>}
      </div>

      <SignupStepper currentStep={3} />
      {error && <div className="notice notice-error">{error}</div>}
      {draftError && <div className="notice notice-error">{draftError}</div>}

      {verification ? (
        <div className="card">
          <p className="card-title">Payment verified</p>
          <p>Your payment has been verified. Thank you.</p>
          <p className="hint">Verified on {formatDate(verification.verifiedAt)} by {verification.verifiedBy}.</p>
        </div>
      ) : !accepting ? (
        <div className="card">
          <EmptyState
            title="Payments are currently paused"
            hint={
              submission.status === "submitted"
                ? "Your payment details are in and will be verified. You do not need to do anything else."
                : "Please check back later. If you have already paid, use the contact link in the footer."
            }
          />
        </div>
      ) : (
        <div className="pay-layout">
          <div className="card pay-qr-card">
            <p className="card-title">Complete your payment</p>
            <p className="hint">
              Amount {feeText} · <span className="badge badge-blue">QR-{submission.qrSlot}</span> is
              assigned to you
            </p>
            <p className="hint">
              {isMobileDevice
                ? "On mobile, Pay now opens your UPI app. You can also scan the QR."
                : "On desktop, scan the QR code using a UPI app on your phone."}
            </p>
            {upiId ? (
              <a className="btn btn-primary pay-now-btn" href={upiHref}>
                Pay {feeText} now
              </a>
            ) : (
              <p className="hint">
                UPI pay is not enabled for your QR — please use Show QR code to pay.
              </p>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setView(effectiveView === "qr" ? "pay" : "qr")}
            >
              {effectiveView === "qr" ? (upiId ? "Switch to UPI pay" : "Close QR") : "Show QR code"}
            </button>
            {effectiveView === "qr" && (
              myQr && myQr.dataUrl ? (
                <>
                  <img className="pay-qr-image" src={myQr.dataUrl} alt={`UPI QR code ${submission.qrSlot}`} />
                  <p className="hint">Scan with any UPI app to pay {feeText}. Pay to this QR only.</p>
                </>
              ) : (
                <EmptyState
                  title="No QR available right now"
                  hint="Please check back later. If you have already paid, use the contact link in the footer."
                />
              )
            )}
            {upiId && effectiveView === "pay" && (
              <p className="hint">Tapping Pay now opens your UPI app with the amount filled in.</p>
            )}
          </div>

          <div className="card">
            <p className="card-title">Payment details</p>
            {submission.status === "submitted" ? (
              <div>
                <p>Your payment details were submitted and are awaiting admin verification.</p>
                <ul className="pay-summary">
                  <li>Amount: {feeText}</li>
                  <li>Paid to: QR-{submission.qrSlot}</li>
                  <li>From: {submission.payerName} ({submission.payerBank})</li>
                  <li>Transaction ID (last 4 digits): {submission.transactionRef}</li>
                  {submission.proofUrl && <li>Proof: screenshot uploaded</li>}
                </ul>
                <p className="hint">If you entered details incorrectly, use the contact link in the footer.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                {!draftError && (
                  <p className="hint" role="status">
                    {draftState === "saving" ? "Saving payment draft…" : "Payment draft saved."}
                  </p>
                )}
                <div className="field">
                  <label htmlFor="pay-name">Account holder name (account you paid from)</label>
                  <input
                    id="pay-name"
                    className="input"
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    maxLength={120}
                    placeholder="e.g. Ramesh Kumar"
                  />
                </div>
                <div className="field">
                  <label htmlFor="pay-bank">Bank / UPI app of the account</label>
                  <input
                    id="pay-bank"
                    className="input"
                    value={payerBank}
                    onChange={(e) => setPayerBank(e.target.value)}
                    maxLength={120}
                    placeholder="e.g. HDFC Bank"
                  />
                </div>
                <div className="field">
                  <label htmlFor="pay-ref">Transaction ID (last 4 digits)</label>
                  <input
                    id="pay-ref"
                    className="input"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                    placeholder="e.g. 4821"
                    inputMode="numeric"
                  />
                </div>
                <div className="field">
                  <label htmlFor="pay-proof">Payment screenshot (required)</label>
                  {proofUrl ? (
                    <div className="pay-proof-preview">
                      <img src={proofUrl} alt="Payment screenshot" />
                      <div>
                        <p className="hint">Screenshot attached.</p>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setProofUrl("")}>
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="pay-qr-file">
                      <span>Choose screenshot</span>
                      <input id="pay-proof" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleProofFile} />
                    </label>
                  )}
                  <p className="hint">
                    Upload the successful payment screen from your UPI app so the admin can verify
                    instantly.
                  </p>
                </div>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Submitting…" : "Submit payment details"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}