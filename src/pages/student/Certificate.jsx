import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { organization } from "../../config/organization";
import { generateCertificatePdf } from "../../utils/pdf/certificate";
import { formatDate } from "../../utils/format";
import EmptyState from "../../components/EmptyState";

export default function StudentCertificate() {
  const { profile } = useAuth();
  const [busyDocument, setBusyDocument] = useState("");
  const [error, setError] = useState("");

  if (!profile) return null;
  const cert = profile.internship?.certificate;

  function handleDownload(kind) {
    setBusyDocument(kind);
    setError("");
    try {
      const document = generateCertificatePdf(profile);
      const safeName = String(profile.name || "student").replace(/\s+/g, "-");
      document.save(`VLSI-Course-Certificate-${safeName}.pdf`);
    } catch (downloadError) {
      console.error(downloadError);
      setError("Could not generate the PDF. Please try again.");
    } finally {
      setBusyDocument("");
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Certificate &amp; NDA</h1>
          <p className="page-sub">Your course documents and signing information.</p>
        </div>
      </div>

      {error && <div className="notice notice-error">{error}</div>}

      <div className="grid grid-2">
        <div className="card">
          <h3 className="card-title">Non-disclosure agreement</h3>
          <p>
            The approved NDA document and signing workflow have not been added yet. The admin will
            publish the document here once its terms and signing provider are confirmed.
          </p>
          <p className="hint">
            Use the contact link in the footer for the current status. Do not sign an unofficial copy.
          </p>
        </div>

        <div className="card">
          <h3 className="card-title">Course completion certificate</h3>
          {cert ? (
            <>
              <dl className="detail-list">
                <div><dt>Certificate ID</dt><dd className="mono">{cert.number}</dd></div>
                <div><dt>Issued on</dt><dd>{formatDate(cert.issuedAt)}</dd></div>
                <div><dt>Course completed</dt><dd>{organization.program}</dd></div>
                <div><dt>Issued by</dt><dd>{cert.issuerName || organization.name}</dd></div>
              </dl>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleDownload("certificate")}
                disabled={Boolean(busyDocument)}
              >
                {busyDocument === "certificate" ? "Generating…" : "Download certificate"}
              </button>
              <p className="hint">
                Verify this certificate using the ID above or{" "}
                <Link to={`/verify?c=${encodeURIComponent(cert.number)}`}>open its verification page</Link>.
              </p>
            </>
          ) : (
            <EmptyState
              title="Your certificate is not issued yet"
              hint={`Your instructor will confirm course completion. ${organization.program} · ${organization.duration}.`}
            />
          )}
        </div>
      </div>
    </div>
  );
}
