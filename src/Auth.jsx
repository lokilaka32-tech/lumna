import { useState } from "react";
import { supabase } from "./supabaseClient";
import "./Auth.css";

export default function Auth() {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");

  function changeMode(newMode) {
    setMode(newMode);
    setMessage("");
    setMessageType("success");
    setPassword("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();

    try {
      if (mode === "signup") {
        const cleanName = name.trim();
        const cleanUsername = username.trim().toLowerCase();

        if (!cleanName || !cleanUsername || !cleanEmail || !password) {
          throw new Error("Please complete all fields.");
        }

        if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
          throw new Error(
            "Username must be 3–20 characters using letters, numbers, or underscores."
          );
        }

        if (password.length < 6) {
          throw new Error("Password must contain at least 6 characters.");
        }

        const { error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              display_name: cleanName,
              username: cleanUsername,
            },
          },
        });

        if (error) throw error;

        setMessage(
          "Account created! Check your email for the confirmation link."
        );
        setMessageType("success");
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) throw error;
      } else {
        if (!cleanEmail) {
          throw new Error("Please enter your email address.");
        }

        const redirectUrl =
          window.location.origin + "/reset-password";

        const { error } = await supabase.auth.resetPasswordForEmail(
          cleanEmail,
          {
            redirectTo: redirectUrl,
          }
        );

        if (error) throw error;

        setMessage(
          "If an account exists, a password reset email will be sent."
        );
        setMessageType("success");
      }
    } catch (error) {
      setMessage(error.message || "Something went wrong. Please try again.");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">LUMNA</div>

        <p className="auth-tagline">YOUR SPACE, YOUR STORY</p>

        <h1>
          {mode === "login"
            ? "Welcome back"
            : mode === "signup"
              ? "Create your universe"
              : "Reset your password"}
        </h1>

        <p className="auth-description">
          {mode === "login"
            ? "Welcome back to your space."
            : mode === "signup"
              ? "Join LUMNA and start sharing your story."
              : "Enter your email to receive a reset link."}
        </p>

        <form onSubmit={handleSubmit}>
          {mode === "signup" && (
            <>
              <label htmlFor="name">Full name</label>
              <input
                id="name"
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />

              <label htmlFor="username">Username</label>
              <input
                id="username"
                type="text"
                placeholder="Choose a username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
              />
            </>
          )}

          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          {mode !== "forgot" && (
            <>
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={6}
              />
            </>
          )}

          {mode === "login" && (
            <button
              type="button"
              className="forgot-button"
              onClick={() => changeMode("forgot")}
            >
              Forgot password?
            </button>
          )}

          {message && (
            <p
              className={`auth-message ${
                messageType === "error" ? "auth-error" : ""
              }`}
            >
              {message}
            </p>
          )}

          <button
            className="auth-button"
            type="submit"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Log in"
                : mode === "signup"
                  ? "Create account"
                  : "Send reset link"}
          </button>
        </form>

        <p className="auth-switch">
          {mode === "login" ? (
            <>
              New to LUMNA?{" "}
              <button
                type="button"
                onClick={() => changeMode("signup")}
              >
                Sign up
              </button>
            </>
          ) : mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => changeMode("login")}
              >
                Log in
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => changeMode("login")}
            >
              Back to login
            </button>
          )}
        </p>
      </div>
    </div>
  );
}