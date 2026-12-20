import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { api, setStoredToken } from "../services/api";

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function PasswordInput({
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  visible,
  onToggle,
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-700">
        {label}
      </label>
      <div className="relative">
        <input
          type={visible ? "text" : "password"}
          required
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-10 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:text-slate-700"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export default function AuthPage({ mode, onChangeMode, onLoginSuccess }) {
  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Signup state
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot password state
  const [resetEmail, setResetEmail] = useState("");

  // Shared feedback state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const passwordChecks = useMemo(() => {
    return {
      length: signupPassword.length >= 8,
      upper: /[A-Z]/.test(signupPassword),
      lower: /[a-z]/.test(signupPassword),
      number: /\d/.test(signupPassword),
      matches: Boolean(confirmPassword) && signupPassword === confirmPassword,
    };
  }, [signupPassword, confirmPassword]);

  function switchMode(nextMode, options = {}) {
    setError("");
    setSuccess(options.success || "");
    if (options.prefillEmail) {
      setLoginEmail(options.prefillEmail);
    }
    onChangeMode(nextMode);
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const email = loginEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!loginPassword) {
      setError("Please enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await api.login({ email, password: loginPassword });
      setStoredToken(data.access_token);
      setLoginPassword("");
      onLoginSuccess(data.recruiter);
    } catch (err) {
      setError(err.message || "Unable to sign in. Check your credentials.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignupSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const name = fullName.trim();
    const company = companyName.trim();
    const email = signupEmail.trim().toLowerCase();

    if (name.length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (company.length < 2) {
      setError("Company name must be at least 2 characters.");
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (
      !passwordChecks.length ||
      !passwordChecks.upper ||
      !passwordChecks.lower ||
      !passwordChecks.number
    ) {
      setError(
        "Password must be at least 8 characters and include uppercase, lowercase, and a number."
      );
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await api.signup({
        full_name: name,
        company_name: company,
        email,
        password: signupPassword,
        confirm_password: confirmPassword,
      });
      setFullName("");
      setCompanyName("");
      setSignupEmail("");
      setSignupPassword("");
      setConfirmPassword("");
      switchMode("login", {
        prefillEmail: email,
        success: "Account created successfully! Sign in below to access HireSense AI.",
      });
    } catch (err) {
      setError(err.message || "Could not create account. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const email = resetEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await api.forgotPassword(email);
      setSuccess(data.message);
      setResetEmail("");
    } catch (err) {
      setError(err.message || "Unable to submit reset request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
        {/* Left brand panel */}
        <div className="flex flex-col justify-between bg-slate-900 p-8 text-white lg:col-span-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              HireSense <span className="text-indigo-400">AI</span>
            </h1>
            <p className="mt-1 text-xs uppercase tracking-wider text-slate-400">
              HR Recruitment Agent
            </p>
            <h2 className="mt-8 text-xl font-semibold leading-snug">
              Evidence-based resume screening built for responsible hiring teams.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Upload multiple PDF and DOCX resumes, compare candidates against your Job Description with transparent scoring, and keep every decision human-in-the-loop.
            </p>
          </div>

          <div className="mt-8 rounded-xl border border-slate-700 bg-slate-800/70 p-4 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <p className="font-semibold text-white">Protected Recruiter Access</p>
                <p className="mt-1 leading-relaxed text-slate-400">
                  Recruiter credentials are secured with bcrypt hashing and JWT authentication. Candidate PII stays masked by default.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right auth form panel */}
        <div className="p-6 sm:p-8 lg:col-span-7">
          {mode !== "forgot" && (
            <div className="mb-6 flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors ${
                  mode === "login"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode("signup")}
                className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors ${
                  mode === "signup"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {mode === "login" && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <h3 className="text-xl font-bold text-slate-900">
                  Recruiter Sign In
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Access your HireSense AI recruitment dashboard.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="recruiter@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <PasswordInput
                label="Password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                visible={showLoginPassword}
                onToggle={() => setShowLoginPassword((prev) => !prev)}
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => switchMode("forgot")}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </button>

              <p className="pt-2 text-center text-xs text-slate-500">
                New HR recruiter?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className="font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  Create an account
                </button>
              </p>
            </form>
          )}

          {mode === "signup" && (
            <form onSubmit={handleSignupSubmit} className="space-y-3.5">
              <div>
                <h3 className="text-xl font-bold text-slate-900">
                  Create Recruiter Account
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Register to manage Job Descriptions and screen candidates.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Priya Nair"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Company Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    autoComplete="organization"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Acme Talent Labs"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder="priya@acmetalent.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <PasswordInput
                  label="Password"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="Create password"
                  autoComplete="new-password"
                  visible={showSignupPassword}
                  onToggle={() => setShowSignupPassword((prev) => !prev)}
                />
                <PasswordInput
                  label="Confirm Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  autoComplete="new-password"
                  visible={showConfirmPassword}
                  onToggle={() => setShowConfirmPassword((prev) => !prev)}
                />
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px]">
                <span className={passwordChecks.length ? "text-emerald-700" : "text-slate-500"}>
                  {passwordChecks.length ? "✓" : "○"} 8+ characters
                </span>
                <span className={passwordChecks.upper ? "text-emerald-700" : "text-slate-500"}>
                  {passwordChecks.upper ? "✓" : "○"} Uppercase
                </span>
                <span className={passwordChecks.lower ? "text-emerald-700" : "text-slate-500"}>
                  {passwordChecks.lower ? "✓" : "○"} Lowercase
                </span>
                <span className={passwordChecks.number ? "text-emerald-700" : "text-slate-500"}>
                  {passwordChecks.number ? "✓" : "○"} Number
                </span>
                <span className={passwordChecks.matches ? "text-emerald-700" : "text-slate-500"}>
                  {passwordChecks.matches ? "✓" : "○"} Passwords match
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating account...
                  </>
                ) : (
                  "Create Account"
                )}
              </button>

              <p className="pt-1 text-center text-xs text-slate-500">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  Sign in
                </button>
              </p>
            </form>
          )}

          {mode === "forgot" && (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </button>

              <div>
                <h3 className="text-xl font-bold text-slate-900">
                  Reset Password
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Enter your recruiter email address to request password reset instructions.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Registered Email Address
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="recruiter@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  "Request Reset Instructions"
                )}
              </button>

              <p className="text-xs leading-relaxed text-slate-500">
                Note: Live email delivery requires configuring an SMTP provider on the backend server.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
