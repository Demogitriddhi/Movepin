const quickLinks = [
  { label: "Home", href: "#home" },
  { label: "Services", href: "#services" },
  { label: "Vehicle QR", href: "#vehicle-qr" },
  { label: "Pricing", href: "#pricing" },
];

const supportLinks = [
  { label: "FAQs", href: "#faq" },
  { label: "Help Center", href: "#faq" },
  { label: "Privacy Policy", href: "#" },
  { label: "Terms & Conditions", href: "#" },
];

const socials = [
  { label: "LinkedIn", short: "in", href: "#" },
  { label: "X", short: "X", href: "#" },
  { label: "Instagram", short: "IG", href: "#" },
  { label: "Facebook", short: "f", href: "#" },
];

const Footer = () => {
  const year = new Date().getFullYear();

  return (
    <footer id="contact" className="footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <a href="#home" className="logo">
            <span className="logo-mark">M</span>
            Movepin<span className="logo-dot">.</span>
          </a>
          <p>Smart vehicle QR stickers that help people reach you when your vehicle is in the way — privately.</p>
          <div className="socials">
            {socials.map((s) => (
              <a key={s.label} href={s.href} aria-label={s.label}>{s.short}</a>
            ))}
          </div>
        </div>

        <div className="footer-col">
          <h4>Quicklinks</h4>
          {quickLinks.map((l) => <a key={l.label} href={l.href}>{l.label}</a>)}
        </div>

        <div className="footer-col">
          <h4>Support</h4>
          {supportLinks.map((l) => <a key={l.label} href={l.href}>{l.label}</a>)}
        </div>

        <div className="footer-col">
          <h4>Contact</h4>
          <span className="footer-label">Email</span>
          <a href="mailto:support@movepin.com">support@movepin.com</a>
          <span className="footer-label">Phone</span>
          <a href="tel:+910000000000">+91 00000 00000</a>
          <span className="footer-label">Address</span>
          <p>Your office address goes here</p>
        </div>
      </div>

      <div className="container footer-bottom">
        <p>Copyright © {year} All rights reserved Movepin.</p>
      </div>
    </footer>
  );
};

export default Footer;
