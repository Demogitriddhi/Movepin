import { Link } from "react-router-dom";

// Decorative QR-style pattern for the brand panel
const QR_PATTERN = [
  "1111111001011111111",
  "1000001011010000001",
  "1011101000110111101",
  "1011101101010111101",
  "1011101010110111101",
  "1000001001010000001",
  "1111111010101111111",
  "0000000110100000000",
  "1101011011011010110",
  "0110100101100101011",
  "1011011010011011010",
  "0000000101101010110",
  "1111111010110101101",
  "1000001101011010010",
  "1011101011010110101",
  "1011101100101101011",
  "1011101010110010110",
  "1000001101011101001",
  "1111111010100110111",
];

const features = [
  "Your phone number stays private",
  "Instant alerts when someone scans",
  "One account for all your vehicles",
];

const AuthLayout = ({ eyebrow, title, subtitle, sideTitle, sideText, reverse, children }) => {
  return (
    <div className={`auth ${reverse ? "auth-reverse" : ""}`}>
      <aside className="auth-side">
        <Link to="/" className="logo">
          <span className="logo-mark">M</span>
          Movepin<span className="logo-dot">.</span>
        </Link>

        <div className="auth-side-body">
          <div className="qr-sticker" aria-hidden="true">
            <div className="qr-grid">
              {QR_PATTERN.join("").split("").map((cell, i) => (
                <span key={i} className={cell === "1" ? "on" : ""} />
              ))}
            </div>
            <div className="qr-plate">GJ 01 AB 1234</div>
            <span className="qr-ping" />
          </div>

          <h2>{sideTitle}</h2>
          <p>{sideText}</p>

          <ul className="auth-features">
            {features.map((f) => (
              <li key={f}><span className="check">✓</span>{f}</li>
            ))}
          </ul>
        </div>

        <span className="auth-side-foot">© {new Date().getFullYear()} Movepin</span>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <Link to="/" className="auth-back">← Back to home</Link>
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
};

export default AuthLayout;
