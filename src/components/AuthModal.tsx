import { useState } from "react";
import { Mail } from "lucide-react";
import { Dialog } from "./Dialog";

export default function AuthModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/request-magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok)
        return setError(result.error || "Could not send your link. Try again.");
      setPreview(result.previewUrl);
      setSent(true);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={sent ? "Check your inbox" : "Sign in"} onClose={onClose}>
      {sent ? (
        <div className="space-y-5">
          <p>
            {preview ? "Local sign-in link for " : "We sent a sign-in link to "}
            <strong>{email}</strong>. It expires in 15 minutes.
          </p>
          {preview && (
            <a className="primary" href={preview}>
              Open magic link
            </a>
          )}
          <button className="link" onClick={() => setSent(false)}>
            Use a different email
          </button>
        </div>
      ) : (
        <form onSubmit={signIn} className="grid gap-5">
          <p className="muted">
            Save your progress and get exercises that adapt to your Japanese.
            We’ll email you a one-time sign-in link.
          </p>
          <label>
            Email address
            <input
              className="mt-2"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              disabled={busy}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            <Mail size={18} />
            {busy ? "Sending…" : "Send sign-in link"}
          </button>
        </form>
      )}
    </Dialog>
  );
}
