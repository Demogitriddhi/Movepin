import { Link } from "react-router-dom";

const plans = [
  {
    name: "Basic Plan",
    price: "₹99",
    period: "/Year",
    text: "For a single vehicle owner who wants to stay reachable.",
    features: ["1 vehicle QR sticker", "Scan alerts", "Number privacy"],
  },
  {
    name: "Family Plan",
    price: "₹249",
    period: "/Year",
    text: "Cover every vehicle in your household under one account.",
    features: ["Up to 4 vehicle QRs", "Instant SMS & app alerts", "Priority support"],
    featured: true,
  },
  {
    name: "Business Plan",
    price: "₹999",
    period: "/Year",
    text: "For fleets, offices and housing societies.",
    features: ["Unlimited vehicle QRs", "Admin dashboard", "Dedicated support"],
  },
];

const PricingSection = () => {
  return (
    <section id="pricing" className="section">
      <div className="container">
        <div className="section-head">
          <h2>Our Pricing</h2>
          <p>Simple yearly plans. Pick the one that fits your vehicles.</p>
        </div>

        <div className="grid-3 pricing-grid">
          {plans.map((plan) => (
            <div className={`card price-card ${plan.featured ? "featured" : ""}`} key={plan.name}>
              <h3>{plan.name}</h3>
              <div className="price">
                {plan.price}<span>{plan.period}</span>
              </div>
              <p className="price-text">{plan.text}</p>
              <hr />
              <h4>What's Included?</h4>
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}><span className="check">✓</span>{feature}</li>
                ))}
              </ul>
              <Link to="/register-vehicle" className={`btn ${plan.featured ? "btn-light" : "btn-primary"}`}>
                Get Started <span className="btn-arrow">➜</span>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default PricingSection;
