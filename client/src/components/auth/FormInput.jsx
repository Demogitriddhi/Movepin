import { useState } from "react";
import { EyeIcon } from "./Icons.jsx";

const FormInput = ({ label, name, type = "text", value, onChange, error, placeholder, icon, autoComplete }) => {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";

  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <label htmlFor={name}>{label}</label>
      <div className="field-control">
        {icon && <span className="field-icon">{icon}</span>}
        <input
          id={name}
          name={name}
          type={isPassword && showPassword ? "text" : type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${name}-error` : undefined}
        />
        {isPassword && (
          <button
            type="button"
            className="field-toggle"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            <EyeIcon off={showPassword} />
          </button>
        )}
      </div>
      {error && <span className="field-error" id={`${name}-error`}>{error}</span>}
    </div>
  );
};

export default FormInput;
