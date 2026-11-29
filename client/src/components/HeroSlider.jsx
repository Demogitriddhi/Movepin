import { useCallback, useEffect, useRef, useState } from "react";

const slides = [
  {
    tag: "Smart Parking",
    title: "Blocked by a car? Scan & notify in seconds.",
    text: "Movepin QR stickers let anyone reach the vehicle owner instantly — no phone numbers shared.",
    cta: "Get Your QR",
    icon: "🚗",
  },
  {
    tag: "Privacy First",
    title: "Your number stays private, always.",
    text: "People contact you through Movepin, so your personal details are never exposed.",
    cta: "Learn More",
    icon: "🔒",
  },
  {
    tag: "Instant Alerts",
    title: "Get notified the moment someone needs you.",
    text: "Receive a quick alert when your vehicle is blocking the way, and move it before it becomes a problem.",
    cta: "How It Works",
    icon: "🔔",
  },
];

const AUTOPLAY_DELAY = 5000;

const HeroSlider = () => {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef(null);

  const goTo = useCallback((index) => {
    setCurrent((index + slides.length) % slides.length);
  }, []);

  const next = useCallback(() => goTo(current + 1), [current, goTo]);
  const prev = useCallback(() => goTo(current - 1), [current, goTo]);

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(next, AUTOPLAY_DELAY);
    return () => clearTimeout(timer);
  }, [current, paused, next]);

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) (diff > 0 ? next : prev)();
    touchStartX.current = null;
  };

  const scrollToQR = () => {
    document.getElementById("vehicle-qr")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section
      id="home"
      className="slider"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-roledescription="carousel"
    >
      <div className="slider-track" style={{ transform: `translateX(-${current * 100}%)` }}>
        {slides.map((slide, i) => (
          <div className="slide" key={slide.title} aria-hidden={i !== current}>
            <div className="container slide-inner">
              <div className="slide-content">
                <span className="eyebrow">{slide.tag}</span>
                <h1>{slide.title}</h1>
                <p>{slide.text}</p>
                <button type="button" className="btn btn-primary" onClick={scrollToQR} tabIndex={i === current ? 0 : -1}>
                  {slide.cta} <span className="btn-arrow">➜</span>
                </button>
              </div>
              <div className="slide-visual" aria-hidden="true">
                <div className="slide-card slide-card-back" />
                <div className="slide-card slide-card-front">{slide.icon}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <button type="button" className="slider-arrow left" onClick={prev} aria-label="Previous slide">‹</button>
      <button type="button" className="slider-arrow right" onClick={next} aria-label="Next slide">›</button>

      <div className="slider-dots">
        {slides.map((slide, i) => (
          <button
            type="button"
            key={slide.title}
            className={`slider-dot ${i === current ? "active" : ""}`}
            onClick={() => goTo(i)}
            aria-label={`Go to slide ${i + 1}`}
          />
        ))}
      </div>
    </section>
  );
};

export default HeroSlider;
