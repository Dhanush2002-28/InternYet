import { useState } from "react";

export default function PasswordInput({
  id,
  label,
  value,
  onChange,
  autoComplete = "current-password",
  minLength,
  required = false,
  disabled = false
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="password-input-control">
      <input
        id={id}
        className="input password-input"
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        minLength={minLength}
        required={required}
        disabled={disabled}
        aria-label={label}
      />
      <button
        type="button"
        className="password-visibility-toggle"
        onClick={() => setVisible((current) => !current)}
        aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
        aria-pressed={visible}
        disabled={disabled}
      >
        {visible ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8" />
            <path d="M9.9 5.2A10.7 10.7 0 0112 5c5.2 0 8.6 4.7 9.5 6.1a1.6 1.6 0 010 1.8 16 16 0 01-3.1 3.4M6.2 6.2a16.8 16.8 0 00-3.7 4.9 1.6 1.6 0 000 1.8C3.4 14.3 6.8 19 12 19a10 10 0 004.1-.9" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6z" />
            <circle cx="12" cy="12" r="2.5" />
          </svg>
        )}
      </button>
    </div>
  );
}
