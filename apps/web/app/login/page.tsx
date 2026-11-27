"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Boxes, Check, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { User } from "@/lib/types";
import { ErrorBox, Field, Submit } from "@/components/ui";
export default function Login() {
  const [email, setEmail] = useState("admin@rove.demo");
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
          <span className="eyebrow">COMMERCE, CONNECTED.</span>
          <h1>
            Every channel.
            <br />
            One clear view.
          </h1>
          <p>
            Your products, orders and people.
            <br />
            Working together in one place.
          </p>
          <div className="login-features">
            {[
              "Stay in sync across five marketplaces",
              "Keep every unit of inventory accounted for",
              "Give every customer a better experience",
            ].map((t) => (
              <div key={t}>
                <Check size={16} />
                {t}
              </div>
            ))}
          </div>
        </div>
        <span className="login-foot">
          Built for the people behind every order.
        </span>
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
          <p>Sign in to your commerce workspace.</p>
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
          <div className="demo-access">
            <strong>Exploring the demo?</strong>
            <p>
              Choose a role below, then enter the password provided in the
              README.
            </p>
            <div className="demo-role-buttons">
              {["admin", "operations", "support", "viewer"].map((role) => (
                <button
                  type="button"
                  className={email === role + "@rove.demo" ? "selected" : ""}
                  key={role}
                  onClick={() => setEmail(role + "@rove.demo")}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>
          <small className="muted">
            Secure sessions · Role-based access · Activity tracking
          </small>
        </form>
      </section>
    </main>
  );
}
