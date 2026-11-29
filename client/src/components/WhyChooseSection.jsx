import { useState } from "react";

const faqs = [
  {
    q: "What is a Movepin vehicle QR?",
    a: "It's a unique QR sticker linked to your vehicle. Anyone can scan it to let you know your vehicle needs to be moved.",
  },
  {
    q: "Will people see my phone number?",
    a: "No. Messages are sent through Movepin, so your phone number and personal details stay private.",
  },
  {
    q: "Do people need an app to scan it?",
    a: "No app is needed. Any phone camera can scan the QR and open the Movepin page in the browser.",
  },
  {
    q: "Can I use one account for many vehicles?",
    a: "Yes. You can register several vehicles and create a separate QR for each one.",
  },
];

const stats = [
  { value: "10s", label: "Average alert time" },
  { value: "100%", label: "Number privacy" },
  { value: "24/7", label: "Always reachable" },
];

const WhyChooseSection = () => {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section id="faq" className="section section-light bg-mint">
      <div className="container">
        <div className="section-head">
          <h2>Why Choose Us</h2>
          <p>A simple, private way to solve parking problems for everyone on the road.</p>
        </div>

        <div className="why-grid">
          <div className="faq-list">
            {faqs.map((item, i) => {
              const isOpen = openIndex === i;
              return (
                <div className={`faq-item ${isOpen ? "open" : ""}`} key={item.q}>
                  <button
                    type="button"
                    className="faq-question"
                    onClick={() => setOpenIndex(isOpen ? -1 : i)}
                    aria-expanded={isOpen}
                  >
                    {item.q}
                    <span className="faq-chevron">⌄</span>
                  </button>
                  <div className="faq-answer">
                    <p>{item.a}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="why-panel">
            <div className="why-panel-icon">📍</div>
            <h3>Park freely. Stay reachable.</h3>
            <div className="why-stats">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <strong>{stat.value}</strong>
                  <span>{stat.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default WhyChooseSection;
