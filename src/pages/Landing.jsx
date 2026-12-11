import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { organization } from "../config/organization";
import { roleHome } from "../components/ProtectedRoute";
import ThemeToggle from "../components/ThemeToggle";

function Icon({ children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const FEATURES = [
  {
    icon: (
      <Icon>
        <path d="M22 10 12 5 2 10l10 5 10-5z" />
        <path d="M6 12.5V17c0 1.66 2.69 3 6 3s6-1.34 6-3v-4.5" />
        <path d="M22 10v6" />
      </Icon>
    ),
    title: "Your Profile, One Place",
    desc: "Your details, academic information, course progress and documents — always in sync, always accessible."
  },
  {
    icon: (
      <Icon>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
        <path d="M9 13h6" />
        <path d="M9 17h6" />
      </Icon>
    ),
    title: "Registration Confirmation",
    desc: "Submit your course details once and keep your registration status available in the portal."
  },
  {
    icon: (
      <Icon>
        <path d="m23 7-7 5 7 5V7z" />
        <rect x="1" y="5" width="15" height="14" rx="2" />
      </Icon>
    ),
    title: "Course Documents",
    desc: "Keep NDA information and your course certificate together in your portal."
  },
  {
    icon: (
      <Icon>
        <circle cx="12" cy="8" r="6" />
        <path d="M8.5 13.5 7 22l5-3 5 3-1.5-8.5" />
      </Icon>
    ),
    title: "Certificate on Completion",
    desc: "Complete the course and receive a certificate — with a unique ID — ready to download and verify."
  },
  {
    icon: (
      <Icon>
        <path d="M3 3v18h18" />
        <path d="M7 16v-5" />
        <path d="M12 16V8" />
        <path d="M17 16v-3" />
      </Icon>
    ),
    title: "Track Your Progress",
    desc: "See assignment submissions, project grades, payment progress and course documents."
  },
  {
    icon: (
      <Icon>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="m9 12 2 2 4-4" />
      </Icon>
    ),
    title: "Secure by Design",
    desc: "Firebase authentication and protected accounts — your profile and documents stay private to you."
  }
];

const SKILLS = [
  "Digital logic design and semiconductor fundamentals",
  "Verilog HDL and RTL design",
  "Simulation, verification and debugging workflows",
  "ASIC and FPGA design fundamentals",
  "A guided VLSI design project"
];

const RECEIVES = [
  "One-time course registration confirmation",
  "NDA and course documents",
  "Guidance on your course progress",
  "Assignments and individual project submissions with mentor feedback",
  "Course completion certificate with a unique ID",
  "Practical VLSI design project experience"
];

const ELIGIBILITY = [
  {
    icon: (
      <Icon>
        <path d="M22 10 12 5 2 10l10 5 10-5z" />
        <path d="M6 12.5V17c0 1.66 2.69 3 6 3s6-1.34 6-3v-4.5" />
        <path d="M22 10v6" />
      </Icon>
    ),
    title: "Engineering students and graduates",
    desc: "Designed for learners interested in VLSI, electronics and semiconductor design."
  },
  {
    icon: (
      <Icon>
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <path d="M8 21h8" />
        <path d="M12 17v4" />
      </Icon>
    ),
    title: "A device and stable internet",
    desc: "Use the portal to complete registration, manage documents and follow course information."
  },
  {
    icon: (
      <Icon>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </Icon>
    ),
    title: "Consistency for the duration",
    desc: `Commit to the full ${organization.duration.toLowerCase()} program — attendance and milestones matter.`
  },
  {
    icon: (
      <Icon>
        <path d="m16 18 6-6-6-6" />
        <path d="m8 6-6 6 6 6" />
      </Icon>
    ),
    title: "Interest in electronics",
    desc: "Basic digital electronics is helpful; curiosity and willingness to learn are most important."
  }
];

export default function Landing() {
  const { user, profile } = useAuth();
  const loggedIn = Boolean(user && profile);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const chips = document.querySelectorAll(".preview-float-1, .preview-float-2");
    if (!chips.length) return;
    const reset = () => {
      chips.forEach((el) => el.classList.add("anim-reset"));
      requestAnimationFrame(() =>
        requestAnimationFrame(() => chips.forEach((el) => el.classList.remove("anim-reset")))
      );
    };
    const id = setInterval(reset, 25000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-header-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">VC</span>
            <span className="brand-name">{organization.shortName}</span>
          </Link>
          <nav className="landing-nav">
            <a className="link-plain" href="#features">Features</a>
            <a className="link-plain" href="#included">What you get</a>
            <a className="link-plain" href="#program">Program</a>
            <a className="link-plain" href="#eligibility">Eligibility</a>
            <ThemeToggle />
            {loggedIn ? (
              <Link className="btn btn-primary btn-sm" to={roleHome(profile.role)}>
                Open dashboard
              </Link>
            ) : (
              <>
                <Link className="link-plain" to="/login">Sign in</Link>
                <Link className="btn btn-primary btn-sm" to="/register">Get started</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <section className="landing-hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <span className="hero-badge">{organization.program}</span>
            <h1 className="hero-title">
              Learn VLSI design, <span className="hero-title-accent">all in one portal.</span>
            </h1>
            <p className="hero-sub">
              Register for the VLSI course, manage your documents and receive a verifiable
              certificate when you finish.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary" to="/register">Register now</Link>
              <Link className="btn btn-ghost" to="/login">Sign in</Link>
            </div>
            <p className="hero-note">
              Course registration · Digital documents · Certificate on completion
            </p>
            <div className="hero-stats">
              <div className="hero-stat">
                <span className="hero-stat-num">{organization.duration}</span>
                <span className="hero-stat-label">Program duration</span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-num">100%</span>
                <span className="hero-stat-label">Online course portal</span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-num">0</span>
                <span className="hero-stat-label">Manual paperwork</span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-num">1</span>
                <span className="hero-stat-label">Portal for your course</span>
              </div>
            </div>
          </div>

          <div className="hero-preview" aria-hidden="true">
            <div className="preview-card">
              <div className="preview-topbar">
                <span className="preview-dot" />
                <span className="preview-dot" />
                <span className="preview-dot" />
                <span className="preview-url">vlsi-course-portal.app</span>
              </div>
              <div className="preview-body">
                <div className="preview-greeting">
                  <span className="preview-name">Hello, Ananya</span>
                  <span className="badge badge-green">In progress</span>
                </div>
                <div className="preview-row">
                  <div>
                    <span className="preview-row-title">Course registration</span>
                    <span className="preview-row-meta">Profile submitted · documents ready</span>
                  </div>
                  <span className="preview-btn">Open</span>
                </div>
                <div className="preview-row">
                  <div>
                    <span className="preview-row-title">Enrollment record</span>
                    <span className="preview-row-meta">VLSI Design Course · enrolled</span>
                  </div>
                  <span className="preview-chip">PDF</span>
                </div>
                <div className="preview-row">
                  <div>
                    <span className="preview-row-title">Course certificate</span>
                    <span className="preview-row-meta">Issued after course completion</span>
                  </div>
                  <span className="preview-chip muted">Awaiting</span>
                </div>
              </div>
            </div>
            <div className="preview-float preview-float-1">
              <span className="preview-float-ic">✓</span>
              Certificate issued — Vikram P.
            </div>
            <div className="preview-float preview-float-2">
              <span className="preview-float-ic">▶</span>
              Registration complete
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="features">
        <div className="section-head">
          <h2 className="section-title">Everything built around your VLSI course</h2>
          <p className="section-sub">
            One portal handles course registration, required documents and your completion certificate.
          </p>
        </div>
        <div className="features-grid">
          {FEATURES.map((feature) => (
            <div className="feature-card" key={feature.title}>
              <div className="feature-icon">{feature.icon}</div>
              <h3>{feature.title}</h3>
              <p>{feature.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="included" style={{ paddingTop: 0 }}>
        <div className="section-head">
          <h2 className="section-title">What you will learn in this course</h2>
          <p className="section-sub">
            A structured course with practical outcomes — skills you can demonstrate and a certificate
            to document your learning.
          </p>
        </div>
        <div className="roles-grid">
          <div className="role-card">
            <h3>Skills you will build</h3>
            <p>Practical skills developed through VLSI design exercises and project work.</p>
            <ul className="checklist">
              {SKILLS.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
          <div className="role-card">
            <h3>What you will receive</h3>
            <p>Your course record, certificate and support throughout the program.</p>
            <ul className="checklist">
              {RECEIVES.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="glance" id="program">
        <div className="glance-inner">
          <h2 className="glance-title">{organization.program} at a glance</h2>
          <div className="glance-grid">
            <div className="glance-item">
              <span className="glance-num">{organization.name}</span>
              <span className="glance-label">Organization</span>
            </div>
            <div className="glance-item">
              <span className="glance-num">{organization.duration}</span>
              <span className="glance-label">Duration</span>
            </div>
            <div className="glance-item">
              <span className="glance-num">Online portal</span>
              <span className="glance-label">Mode</span>
            </div>
            <div className="glance-item">
              <span className="glance-num">₹{Number(organization.fee || 0).toLocaleString("en-IN")}</span>
              <span className="glance-label">Course fee</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="eligibility" style={{ paddingTop: 0 }}>
        <div className="section-head">
          <h2 className="section-title">Who should enroll</h2>
          <p className="section-sub">
            If you are interested in semiconductor and VLSI design, this course is for you.
          </p>
        </div>
        <div className="roles-grid">
          {ELIGIBILITY.map((item) => (
            <div className="feature-card" key={item.title}>
              <div className="feature-icon">{item.icon}</div>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="cta">
        <div className="cta-card">
          <div className="cta-copy">
            <span className="eyebrow">Ready when you are</span>
            <h2>Ready to start learning VLSI?</h2>
            <p>Join {organization.program} and track everything in one place.</p>
          </div>
          <div className="cta-actions">
            <Link className="btn btn-primary" to="/register">Register now</Link>
            <Link className="btn btn-ghost" to="/login">Sign in</Link>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="footer-grid">
          <div className="footer-brand">
            <div className="brand">
              <span className="brand-mark">VC</span>
              <span className="brand-name">{organization.shortName}</span>
            </div>
            <p>
              A portal for VLSI course registration, documentation and completion certificates.
            </p>
          </div>
          <div className="footer-col">
            <h4>Program</h4>
            <ul>
              <li><a href="#features">Features</a></li>
              <li><a href="#included">What you get</a></li>
              <li><a href="#program">At a glance</a></li>
              <li><a href="#eligibility">Eligibility</a></li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>Get started</h4>
            <ul>
              <li><Link to="/register">Student registration</Link></li>
              <li><Link to="/login">Sign in</Link></li>
              <li><Link to="/verify">Verify a certificate</Link></li>
              <li>
                <a href={`mailto:${organization.email}`}>Contact admin: {organization.email}</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <div className="footer-bottom-inner">
            <span>© {new Date().getFullYear()} {organization.name}. All rights reserved.</span>
            <span>{organization.website}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}