import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { demoReset } from "../data/demo";
import { organization } from "../config/organization";
import { initials } from "../utils/format";
import ThemeToggle from "../components/ThemeToggle";
import { usePaymentVerified } from "./PaymentGate";

const NAV = {
  student: [
    { to: "/student", label: "Dashboard", end: true },
    { to: "/student/assignments", label: "Assignments" },
    { to: "/student/projects", label: "Projects" },
    { to: "/student/certificate", label: "Certificate" },
    { to: "/student/profile", label: "Profile" },
    { to: "/student/payment", label: "Payment" }
  ],
  studentPayment: [{ to: "/student/payment", label: "Payment" }],
  mentor: [
    { to: "/mentor", label: "Dashboard", end: true },
    { to: "/mentor/assignments", label: "Assignments & grading" },
    { to: "/mentor/students", label: "Learners" }
  ],
  admin: [
    { to: "/admin", label: "Dashboard", end: true },
    { to: "/admin/students", label: "Students" },
    { to: "/admin/mentors", label: "Mentors" },
    { to: "/admin/users", label: "All Users" },
    { to: "/admin/payment", label: "Payments" }
  ]
};

function roleLabel(role) {
  if (role === "mentor") return "Mentor";
  if (role === "admin") return "Admin";
  return "Student";
}

function UserAvatar({ photoURL, name }) {
  return (
    <span className="avatar">
      {photoURL ? <img src={photoURL} alt="" /> : initials(name)}
    </span>
  );
}

export default function Layout() {
  const { user, profile, signOut, isDemoMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const paymentVerified = usePaymentVerified();
  const [menuOpen, setMenuOpen] = useState(false);
  const role = profile?.role;
  const links = role === "student" && paymentVerified !== true
    ? NAV.studentPayment
    : NAV[role] || NAV.student;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  async function handleSignOut() {
    await signOut();
    navigate("/");
  }

  function handleResetDemo() {
    if (window.confirm("Reset all demo data? This clears the seeded demo records in this browser.")) {
      demoReset();
      window.location.reload();
    }
  }

  return (
    <div className="app-shell">
      {isDemoMode && (
        <div className="demo-banner">
          Demo mode — data is stored in this browser only. Configure Firebase to go live.
          <button type="button" className="link-btn" onClick={handleResetDemo}>
            Reset demo data
          </button>
        </div>
      )}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark">VC</span>
            <span className="brand-name">{organization.shortName}</span>
          </div>
          <nav className="topnav" aria-label="Primary navigation">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            className={`menu-toggle${menuOpen ? " open" : ""}`}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
          <div className="topbar-user">
          <UserAvatar photoURL={profile?.photoURL || user?.photoURL} name={profile?.name || user?.name} />
            <div className="topbar-user-meta">
            <span className="topbar-user-name">
              {[profile?.title, profile?.name || user?.name].filter(Boolean).join(" ")}
            </span>
              <span className="role-badge">{roleLabel(role)}</span>
            </div>
            <ThemeToggle />
            <button type="button" className="btn btn-ghost btn-sm signout-btn" onClick={handleSignOut}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="M16 17l5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
              <span className="signout-text">Sign out</span>
            </button>
          </div>
        </div>
        {menuOpen && (
          <>
            <button
              type="button"
              className="mobile-nav-backdrop"
              aria-label="Close navigation menu"
              onClick={() => setMenuOpen(false)}
            />
            <nav className="mobile-nav" aria-label="Mobile navigation">
              <div className="mobile-nav-user">
                <UserAvatar photoURL={profile?.photoURL || user?.photoURL} name={profile?.name || user?.name} />
                <div>
                  <strong>{[profile?.title, profile?.name || user?.name].filter(Boolean).join(" ")}</strong>
                  <span className="role-badge">{roleLabel(role)}</span>
                </div>
              </div>
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) => (isActive ? "active" : "")}
                >
                  {link.label}
                </NavLink>
              ))}
              <button type="button" className="mobile-nav-signout" onClick={handleSignOut}>
                Sign out
              </button>
            </nav>
          </>
        )}
      </header>
      <main key={location.pathname} className="page-content">
        <Outlet />
      </main>
      <footer className="page-footer">
        <div className="page-footer-inner">
          <span>{organization.name} · {organization.shortName}</span>
          <span>Contact admin: <a href={`mailto:${organization.email}`}>{organization.email}</a></span>
          <span>{new Date().getFullYear()}</span>
        </div>
      </footer>
    </div>
  );
}