const steps = [
  { title: "Register your vehicle", text: "Enter your vehicle number to create a unique QR code." },
  { title: "Stick the QR", text: "Print it and place it on your windshield or bike." },
  { title: "Get notified", text: "Anyone blocked by your vehicle scans it to ask you to move." },
];

const VehicleQRSection = () => {
  return (
    <section className="section" id="vehicle-qr">
      <div className="container vqr">
        <div className="vqr-header">
          <span className="eyebrow">Vehicle QR</span>
          <h2>Generate Your Vehicle QR</h2>
          <p>Generate a smart QR sticker for your vehicle so people can reach you without sharing your phone number.</p>
        </div>

        <div className="vqr-steps">
          {steps.map((step, i) => (
            <div className="card vqr-step" key={step.title}>
              <span className="vqr-step-num">{i + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default VehicleQRSection;
