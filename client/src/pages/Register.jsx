import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { safeRedirect } from "../utils/redirect.js";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import FormInput from "../components/auth/FormInput.jsx";
import { UserIcon, MailIcon, PhoneIcon, LockIcon } from "../components/auth/Icons.jsx";
import { registerUser } from "../api/authApi.js";
import { useAuth } from "../context/AuthContext.jsx";

const initialForm = { name: "", email: "", phone: "", password: "", confirmPassword: "" };

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getStrength = (password) => {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return score;
};

const strengthLabels = ["Too weak", "Weak", "Fair", "Good", "Strong"];

const validate = (form) => {
  const errors = {};
  if (form.name.trim().length < 2) errors.name = "Please enter your full name";
  if (!EMAIL_REGEX.test(form.email)) errors.email = "Please enter a valid email address";
  if (!/^\d{10}$/.test(form.phone.replace(/\s/g, ""))) errors.phone = "Phone number must be 10 digits";
  if (form.password.length < 8) errors.password = "Password must be at least 8 characters";
  else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))
    errors.password = "Use at least one letter and one number";
  if (!form.confirmPassword) errors.confirmPassword = "Please confirm your password";
  else if (form.confirmPassword !== form.password) errors.confirmPassword = "Passwords do not match";
  return errors;
};

const Register = () => {
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const { saveSession } = useAuth();
  const navigate = useNavigate();
  // e.g. /login?redirect=/q/abc after scanning a QR
  const [params] = useSearchParams();
  const redirect = params.get("redirect");

  const strength = getStrength(form.password);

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
      const data = await registerUser(form);
      saveSession(data.user, data.token);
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
      eyebrow="Get started"
      title="Create your account"
      subtitle="Register your vehicle and stay reachable — privately."
      sideTitle="Never miss a ‘please move your car’ again."
      sideText="Join Movepin and get a smart QR sticker that lets people reach you in seconds."
    >
      {serverError && <div className="auth-alert error" role="alert">{serverError}</div>}

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <FormInput label="Full name" name="name" value={form.name} onChange={handleChange}
          error={errors.name} placeholder="Enter your name" icon={<UserIcon />} autoComplete="name" />

        <div className="field-row">
          <FormInput label="Email" name="email" type="email" value={form.email} onChange={handleChange}
            error={errors.email} placeholder="you@example.com" icon={<MailIcon />} autoComplete="email" />
          <FormInput label="Phone number" name="phone" type="tel" value={form.phone} onChange={handleChange}
            error={errors.phone} placeholder="10-digit number" icon={<PhoneIcon />} autoComplete="tel" />
        </div>

        <FormInput label="Password" name="password" type="password" value={form.password} onChange={handleChange}
          error={errors.password} placeholder="At least 8 characters" icon={<LockIcon />} autoComplete="new-password" />

        {form.password && (
          <div className={`strength strength-${strength}`}>
            <div className="strength-bars">
              {[1, 2, 3, 4].map((n) => <span key={n} className={n <= strength ? "on" : ""} />)}
            </div>
            <span className="strength-label">{strengthLabels[strength]}</span>
          </div>
        )}

        <FormInput label="Confirm password" name="confirmPassword" type="password" value={form.confirmPassword}
          onChange={handleChange} error={errors.confirmPassword} placeholder="Re-enter your password"
          icon={<LockIcon />} autoComplete="new-password" />

        <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
          {loading ? "Creating account..." : <>Create Account <span className="btn-arrow">➜</span></>}
        </button>
      </form>

      <p className="auth-switch">
        Already have an account? <Link to={redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : "/login"}>Log in</Link>
      </p>
    </AuthLayout>
  );
};

export default Register;
