import Link from "next/link";
export default function NotFound() {
  return (
    <main className="auth-error">
      <h1>This page isn’t here</h1>
      <p className="muted">Return to your workspace to continue.</p>
      <Link className="button" href="/dashboard">
        Open dashboard
      </Link>
    </main>
  );
}
