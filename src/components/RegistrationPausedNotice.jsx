import { organization } from "../config/organization";

export default function RegistrationPausedNotice({
  message = "The admin has temporarily stopped registrations. Your saved progress will remain available until registration reopens."
}) {
  return (
    <div className="notice notice-amber" role="status">
      <strong>Registration is paused.</strong> {message}{" "}
      <a href={`mailto:${organization.email}`}>Contact admin: {organization.email}</a>
    </div>
  );
}
