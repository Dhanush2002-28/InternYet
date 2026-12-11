const DEGREE_OPTIONS = [
  "B.Tech",
  "B.E",
  "B.Sc",
  "M.Sc",
  "M.Tech",
  "MCA",
  "BCA",
  "BBA",
  "MBA",
  "MBA (Analytics)",
  "Other"
];

export default function StudentProfileFields({
  form,
  onChange,
  onPhotoChange,
  onPhoneBlur,
  phoneStatus,
  phoneMessage,
  idPrefix,
  locked = false
}) {
  const currentYear = new Date().getFullYear();
  const yearOptions = [];
  for (let year = currentYear - 50; year <= currentYear + 3; year += 1) {
    yearOptions.push(String(year));
  }

  function fieldId(name) {
    return `${idPrefix}-${name}`;
  }

  function localMobileNumber(value) {
    const digits = String(value || "").replace(/\D/g, "");
    if (String(value || "").trim().startsWith("+91")) return digits.slice(2, 12);
    if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
    return digits.slice(0, 10);
  }

  return (
    <>
      <h3 className="form-section">Personal</h3>
      <div className="profile-photo-field">
        {form.photoURL ? (
          <img className="profile-photo-preview" src={form.photoURL} alt="Profile" />
        ) : (
          <span className="profile-photo-preview profile-photo-empty" aria-hidden="true">
            {String(form.name || "?").trim().charAt(0).toUpperCase()}
          </span>
        )}
        <div className="field">
          <label htmlFor={fieldId("photo")}>Profile picture</label>
          <input
            id={fieldId("photo")}
            className="input"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={onPhotoChange}
          />
          <span className="hint">PNG, JPEG, or WebP; up to 5 MB.</span>
        </div>
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={fieldId("title")}>Title</label>
          <select
            id={fieldId("title")}
            className="input"
            value={form.title}
            onChange={(event) => onChange("title", event.target.value)}
            disabled={locked}
            required
          >
            <option value="">Select title…</option>
            <option value="Mr.">Mr.</option>
            <option value="Mrs.">Mrs.</option>
            <option value="Ms.">Ms.</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor={fieldId("name")}>Full name</label>
          <input
            id={fieldId("name")}
            className="input"
            type="text"
            maxLength={80}
            value={form.name}
            onChange={(event) => onChange("name", event.target.value)}
            disabled={locked}
            required
          />
        </div>
        <div className="field">
          <label htmlFor={fieldId("phone")}>Mobile number</label>
          <div className="mobile-number-control">
            <span className="mobile-number-prefix" aria-hidden="true">+91</span>
            <input
              id={fieldId("phone")}
              className="input mobile-number-input"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              value={localMobileNumber(form.phone)}
              placeholder="9876543210"
              readOnly={locked}
              onChange={(event) => {
                let digits = event.target.value.replace(/\D/g, "");
                if (digits.length > 10 && digits.startsWith("91")) digits = digits.slice(2);
                digits = digits.slice(0, 10);
                onChange("phone", digits ? `+91${digits}` : "");
              }}
              onBlur={onPhoneBlur}
              aria-describedby={fieldId("phone-hint")}
              required
            />
          </div>
          <span className="hint" id={fieldId("phone-hint")}>
            +91 is fixed. Enter 10 digits; the number is not OTP-verified.
          </span>
          {phoneStatus === "checking" && <span className="hint" role="status">Checking number availability…</span>}
          {phoneMessage && (
            <span
              className={`phone-availability phone-availability-${phoneStatus}`}
              role={phoneStatus === "taken" || phoneStatus === "error" ? "alert" : "status"}
            >
              {phoneMessage}
            </span>
          )}
        </div>
        <div className="field">
          <label htmlFor={fieldId("email")}>Google account email</label>
          <input
            id={fieldId("email")}
            className="input"
            type="email"
            value={form.email}
            readOnly
            required
          />
        </div>
        <div className="field">
          <label htmlFor={fieldId("dob")}>Date of birth (optional)</label>
          <input
            id={fieldId("dob")}
            className="input"
            type="date"
            value={form.dob}
            onChange={(event) => onChange("dob", event.target.value)}
            disabled={locked}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor={fieldId("address")}>Address (optional)</label>
        <input
          id={fieldId("address")}
          className="input"
          type="text"
          maxLength={250}
          value={form.address}
          onChange={(event) => onChange("address", event.target.value)}
          disabled={locked}
        />
      </div>

      <h3 className="form-section">Current / highest qualification</h3>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={fieldId("degree")}>Current degree / qualification</label>
          <select
            id={fieldId("degree")}
            className="input"
            value={form.degree}
            onChange={(event) => onChange("degree", event.target.value)}
            disabled={locked}
            required
          >
            <option value="">Select qualification…</option>
            {DEGREE_OPTIONS.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </div>
        {form.degree === "Other" && (
          <div className="field">
            <label htmlFor={fieldId("degreeOther")}>Qualification name</label>
            <input
              id={fieldId("degreeOther")}
              className="input"
              type="text"
              maxLength={100}
              value={form.degreeOther}
              onChange={(event) => onChange("degreeOther", event.target.value)}
              disabled={locked}
              required
            />
          </div>
        )}
        <div className="field">
          <label htmlFor={fieldId("branch")}>Branch / specialization</label>
          <input
            id={fieldId("branch")}
            className="input"
            type="text"
            maxLength={100}
            value={form.branch}
            onChange={(event) => onChange("branch", event.target.value)}
            disabled={locked}
          />
        </div>
        <div className="field">
          <label htmlFor={fieldId("university")}>University / college</label>
          <input
            id={fieldId("university")}
            className="input"
            type="text"
            maxLength={120}
            value={form.university}
            onChange={(event) => onChange("university", event.target.value)}
            disabled={locked}
            required
          />
        </div>
        <div className="field">
          <label htmlFor={fieldId("graduationYear")}>Expected / completion year</label>
          <select
            id={fieldId("graduationYear")}
            className="input"
            value={form.graduationYear}
            onChange={(event) => onChange("graduationYear", event.target.value)}
            disabled={locked}
            required
          >
            <option value="">Select year…</option>
            {yearOptions.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={fieldId("scoreType")}>Current result type</label>
          <select
            id={fieldId("scoreType")}
            className="input"
            value={form.scoreType}
            onChange={(event) => onChange("scoreType", event.target.value)}
            disabled={locked}
            required
          >
            <option value="">Select result type…</option>
            <option value="CGPA">CGPA (out of 10)</option>
            <option value="Percentage">Percentage</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor={fieldId("score")}>Current CGPA / percentage</label>
          <input
            id={fieldId("score")}
            className="input"
            type="number"
            inputMode="decimal"
            min="0"
            max={form.scoreType === "CGPA" ? "10" : "100"}
            step="0.01"
            value={form.score}
            onChange={(event) => onChange("score", event.target.value)}
            disabled={locked}
            required
          />
        </div>
      </div>

      <h3 className="form-section">Previous qualification (if applicable)</h3>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={fieldId("previousDegree")}>Previous degree / qualification</label>
          <select
            id={fieldId("previousDegree")}
            className="input"
            value={form.previousDegree}
            onChange={(event) => onChange("previousDegree", event.target.value)}
            disabled={locked}
          >
            <option value="">None</option>
            {DEGREE_OPTIONS.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </div>
        {form.previousDegree && (
          <>
            {form.previousDegree === "Other" && (
              <div className="field">
                <label htmlFor={fieldId("previousDegreeOther")}>Previous qualification name</label>
                <input
                  id={fieldId("previousDegreeOther")}
                  className="input"
                  type="text"
                  maxLength={100}
                  value={form.previousDegreeOther}
                  onChange={(event) => onChange("previousDegreeOther", event.target.value)}
                  disabled={locked}
                  required
                />
              </div>
            )}
            <div className="field">
              <label htmlFor={fieldId("previousBranch")}>Branch / specialization</label>
              <input
                id={fieldId("previousBranch")}
                className="input"
                type="text"
                maxLength={100}
                value={form.previousBranch}
                onChange={(event) => onChange("previousBranch", event.target.value)}
                disabled={locked}
              />
            </div>
            <div className="field">
              <label htmlFor={fieldId("previousUniversity")}>University / college</label>
              <input
                id={fieldId("previousUniversity")}
                className="input"
                type="text"
                maxLength={120}
                value={form.previousUniversity}
                onChange={(event) => onChange("previousUniversity", event.target.value)}
                disabled={locked}
                required
              />
            </div>
            <div className="field">
              <label htmlFor={fieldId("previousGraduationYear")}>Completion year</label>
              <select
                id={fieldId("previousGraduationYear")}
                className="input"
                value={form.previousGraduationYear}
                onChange={(event) => onChange("previousGraduationYear", event.target.value)}
                disabled={locked}
                required
              >
                <option value="">Select year…</option>
                {yearOptions.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={fieldId("previousScoreType")}>Previous result type</label>
              <select
                id={fieldId("previousScoreType")}
                className="input"
                value={form.previousScoreType}
                onChange={(event) => onChange("previousScoreType", event.target.value)}
                disabled={locked}
                required
              >
                <option value="">Select result type…</option>
                <option value="CGPA">CGPA (out of 10)</option>
                <option value="Percentage">Percentage</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={fieldId("previousScore")}>Previous CGPA / percentage</label>
              <input
                id={fieldId("previousScore")}
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                max={form.previousScoreType === "CGPA" ? "10" : "100"}
                step="0.01"
                value={form.previousScore}
                onChange={(event) => onChange("previousScore", event.target.value)}
                disabled={locked}
                required
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}
