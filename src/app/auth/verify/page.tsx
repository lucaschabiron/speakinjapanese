"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function VerifyContent() {
  const legacyToken = useSearchParams().get("token");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    const token =
      new URLSearchParams(location.hash.slice(1)).get("token") || legacyToken;
    if (!token) return setError("This link is incomplete. Request a new link.");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/verify-magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (response.ok) return window.location.replace("/");
      setError(
        response.status === 401
          ? "This link has expired or was already used. Request a new one from the home page."
          : "Could not verify your link. Please try again.",
      );
    } catch {
      setError("Could not connect. Please try again.");
    }
    setBusy(false);
  }
  return (
    <main className="verify">
      <h2>Speak in Japanese</h2>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <p>Confirm your sign-in on this device to continue practicing.</p>
      )}
      <button className="primary" disabled={busy} onClick={confirm}>
        {busy ? "Signing in…" : "Confirm sign-in"}
      </button>
      <Link className="link" href="/">
        Back to practice
      </Link>
    </main>
  );
}

export default function VerifyMagicLink() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <VerifyContent />
    </Suspense>
  );
}
