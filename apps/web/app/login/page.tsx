"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Boxes, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { User } from "@/lib/types";
import { ErrorBox, Field, Submit } from "@/components/ui";
export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<Error | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const client = useQueryClient();
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const user = await api<User>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      client.setQueryData(["me"], user);
      router.replace("/dashboard");
    } catch (e) {
      setError(e as Error);
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="login-page">
      <section className="login-story">
        <div className="brand">
          ROVE<span className="brand-mark">®</span>
        </div>
        <div className="login-copy">
          <h1>
            Commerce
            <br />
            operations.
          </h1>
        </div>
        <div className="login-orbit">
          <Boxes size={100} strokeWidth={0.6} />
        </div>
      </section>
      <section className="login-form-section">
        <form onSubmit={submit} className="login-form">
          <span className="login-icon">
            <ShieldCheck size={25} />
          </span>
          <h2>Welcome back</h2>
          {error && <ErrorBox error={error} />}
          <Field label="Work email">
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password">
            <input
              type="password"
              autoComplete="current-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Submit pending={pending}>Sign in</Submit>
        </form>
      </section>
    </main>
  );
}
