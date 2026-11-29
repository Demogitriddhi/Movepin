import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { safeRedirect } from "../utils/redirect.js";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import FormInput from "../components/auth/FormInput.jsx";
import { MailIcon, LockIcon } from "../components/auth/Icons.jsx";
import { loginUser } from "../api/authApi.js";
import { useAuth } from "../context/AuthContext.jsx";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (form) => {
  const errors = {};
  if (!EMAIL_REGEX.test(form.email)) errors.email = "Please enter a valid email address";
  if (!form.password) errors.password = "Please enter your password";
  return errors;
};

const Login = () => {
  const [form, setForm] = useState({ email: "", password: "" });
  const [remember, setRemember] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const { saveSession } = useAuth();
  const navigate = useNavigate();
  // e.g. /login?redirect=/q/abc after scanning a QR
  const [params] = useSearchParams();
  const redirect = params.get("redirect");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError("");
    const validationErrors = validate(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setLoading(true);
    try {
      const data = await loginUser(form);
      saveSession(data.user, data.token, remember);
      navigate(safeRedirect(redirect), { replace: true });
    } catch (err) {
      setErrors(err.errors);
      setServerError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      reverse
      eyebrow="Welcome back"
      title="Log in to Movepin"
      subtitle="Manage your vehicles and see who needs you to move."
      sideTitle="Your vehicles, always reachable."
      sideText="Log in to manage your QR stickers and alerts from one place."
    >
      {serverError && <div className="auth-alert error" role="alert">{serverError}</div>}

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <FormInput label="Email" name="email" type="email" value={form.email} onChange={handleChange}
          error={errors.email} placeholder="you@example.com" icon={<MailIcon />} autoComplete="email" />

        <FormInput label="Password" name="password" type="password" value={form.password} onChange={handleChange}
          error={errors.password} placeholder="Enter your password" icon={<LockIcon />} autoComplete="current-password" />

        <div className="auth-options">
          <label className="checkbox">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <span>Remember me</span>
          </label>
          <a href="#" className="auth-link">Forgot password?</a>
        </div>

        <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
          {loading ? "Logging in..." : <>Log In <span className="btn-arrow">➜</span></>}
        </button>
      </form>

      <p className="auth-switch">
        New to Movepin? <Link to={redirect ? `/register?redirect=${encodeURIComponent(redirect)}` : "/register"}>Create an account</Link>
      </p>
    </AuthLayout>
  );
};

export default Login;
