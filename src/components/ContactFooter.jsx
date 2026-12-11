import { organization } from "../config/organization";

export default function ContactFooter() {
  return (
    <footer className="contact-footer">
      Contact admin: <a href={`mailto:${organization.email}`}>{organization.email}</a>
    </footer>
  );
}
