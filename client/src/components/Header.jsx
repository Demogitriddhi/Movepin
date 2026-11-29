import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

const navLinks = [
  { label: "Home", href: "#home" },
  { label: "Services", href: "#services" },
  { label: "Vehicle QR", href: "#vehicle-qr" },
  { label: "FAQs", href: "#faq" },
  { label: "Pricing", href: "#pricing" },
  { label: "Contact", href: "#contact" },
];

const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user, isLoggedIn, logout } = useAuth();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`header ${scrolled ? "scrolled" : ""}`}>
      <div className="container header-inner">
        <a href="#home" className="logo">
          <span className="logo-mark">M</span>
          Movepin<span className="logo-dot">.</span>
        </a>

        <nav className={`nav ${menuOpen ? "open" : ""}`}>
          {navLinks.map((link) => (
            <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)}>
              {link.label}
            </a>
          ))}
          {isLoggedIn ? (
            <div className="nav-user">
              <Link to="/dashboard" className="nav-dashboard" onClick={() => setMenuOpen(false)}>
                <span className="nav-avatar" aria-hidden="true">{user.name.charAt(0).toUpperCase()}</span>
                <span className="nav-user-name">Dashboard</span>
              </Link>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => { logout(); setMenuOpen(false); }}
              >
                Logout
              </button>
            </div>
          ) : (
            <Link to="/register-vehicle" className="btn btn-primary nav-cta" onClick={() => setMenuOpen(false)}>
              Register Vehicle <span className="btn-arrow">➜</span>
            </Link>
          )}
        </nav>

        <button
          type="button"
          className={`menu-toggle ${menuOpen ? "open" : ""}`}
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          <span /><span /><span />
        </button>
      </div>
    </header>
  );
};

export default Header;
