const services = [
  {
    icon: "🏷️",
    title: "Smart QR Stickers",
    text: "Weather-proof QR stickers made for cars, bikes and scooters. Stick it once and you're set.",
  },
  {
    icon: "📲",
    title: "Instant Owner Alerts",
    text: "When someone scans your QR, you get an alert straight away so you can move your vehicle fast.",
  },
  {
    icon: "🛡️",
    title: "Private Contact",
    text: "Your phone number is never shown. All contact goes through Movepin to keep you safe.",
  },
];

const ServicesSection = () => {
  return (
    <section id="services" className="section section-light bg-mint">
      <div className="container">
        <div className="section-head">
          <h2>Our Services</h2>
          <p>Everything you need to stay reachable while parked, without giving away your personal details.</p>
        </div>

        <div className="grid-3">
          {services.map((service) => (
            <div className="card service-card" key={service.title}>
              <div className="service-icon">{service.icon}</div>
              <h3>{service.title}</h3>
              <p>{service.text}</p>
              <a href="#vehicle-qr" className="btn btn-primary btn-sm">
                Read More <span className="btn-arrow">➜</span>
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ServicesSection;
