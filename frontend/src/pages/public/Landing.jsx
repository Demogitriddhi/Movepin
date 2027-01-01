import { ArrowRight, BellRing, Check, CircleGauge, House, Lightbulb, MessageSquare, Phone, Plus, Power, QrCode, ScanLine, Truck, UserRound, Wind } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { QrCard } from '../../components/brand.jsx';
import { Car, ParkingScene } from '../../components/ParkingScene.jsx';
import { CarTurntable } from '../../components/CarTurntable.jsx';
import { Button, Plate } from '../../components/ui.jsx';
import { useSite } from '../../context/SiteContext.jsx';
import { useTitle } from '../../hooks/useApi.js';

const STEPS = [
  ['Register your vehicle', 'Add your bike, car or truck and pay the annual subscription.'],
  ['Get your QR code', 'Download it straight away. We courier a printed card to your address.'],
  ['Put it on the windscreen', 'Anyone you are blocking scans it with a phone camera. They need no app and no account.'],
  ['Hear about it at once', 'You get their message, reply in a tap, and go and move your vehicle.'],
];
// Privacy, told as road signs: red rings forbid, blue discs are yours to set.
const SIGNS = [
  [Phone, true, 'Your number stays with you', 'People ask you to call back, or send a message. Your number appears only if you choose to allow direct calls.', 'lg:pt-20'],
  [House, true, 'Your address is for the courier only', 'It is printed on the envelope that brings your card and shown nowhere else.', 'lg:pt-6'],
  [UserRound, false, 'You choose the name shown', 'Show your full name, your first name only, or no name.', 'lg:pt-28'],
  [Power, false, 'You can switch it off', 'Turn a QR code off in one tap, or replace it. The old code stops working immediately.', 'lg:pt-12'],
];
// What a passer-by can report. `angle` turns the car to the part at `at`; `card` is where its line ends.
// Listed clockwise from the top left, the order in which the car turns.
const NOTICES = [
  { Icon: Lightbulb, title: 'Your lights are on', text: 'Know before the battery runs down.', angle: -128, at: [2.17, -0.56, 0.57], card: [290, 110], place: 'lg:left-0 lg:top-[24%]', lights: true },
  { Icon: Wind, title: 'A window is open', text: 'Close it before the rain gets in.', angle: -195, at: [0.1, 0.74, 1.3], card: [814, 110], place: 'lg:right-0 lg:top-[24%]' },
  { Icon: Truck, title: 'You are about to be towed', text: 'Reach your vehicle while it is still there.', angle: -252, at: [-2.17, 0, 0.56], card: [814, 350], place: 'max-lg:order-4 lg:right-0 lg:top-[76%]' },
  { Icon: CircleGauge, title: 'A tyre looks flat', text: 'Find out before you drive off.', angle: -377, at: [-1.36, -0.95, 0.37], card: [290, 350], place: 'max-lg:order-3 lg:left-0 lg:top-[76%]' },
];
const ALERT_STEPS = [
  [ScanLine, 'They scan your QR code', 'With a phone camera. No app and no account.'],
  [MessageSquare, 'They pick a ready message', 'Or write their own, without seeing your number.'],
  [BellRing, 'You get the alert', 'Reply in a tap, and they see your answer.'],
];
// Where each step sits beside the winding road on wide screens.
const STOPS = ['lg:left-[2.5%] lg:top-[62%]', 'lg:left-[27.5%] lg:bottom-[62%]', 'lg:left-[52.5%] lg:top-[62%]', 'lg:left-[77.5%] lg:bottom-[62%]'];
const ROAD = 'M-900 130H144C270 130 306 390 432 390S594 130 720 130S882 390 1008 390H2100';
const INCLUDED = ['A unique QR code for one vehicle', 'A printed card, couriered to you', 'PNG and PDF downloads', 'Alerts when someone asks you to move'];
const QUESTIONS = [
  ['Does the other person need an app?', 'No. They scan the card with their phone camera and the page opens in their browser. They do not need an account either.'],
  ['Do I have to wait for the printed card?', 'No. You can download your QR code as soon as your payment is confirmed, and use it while the card is on its way.'],
  ['Can I use one card for two vehicles?', 'No. Each vehicle has its own subscription and its own QR code, so a message is always about the right one.'],
  ['Do I need a new card when I renew?', 'No. When you renew, your printed card keeps working.'],
];

const WRAP = 'mx-auto max-w-6xl px-4 sm:px-6';
const TITLE = 'text-[clamp(2.1rem,4.6vw,3.25rem)] leading-[1.04]';

/** An example screen, not a working one: nothing in it can be pressed. */
const Screen = ({ label, className = '', children }) => (
  <div role="img" aria-label={label} className={`w-full max-w-sm rounded-[2.2rem] border-[7px] bg-white p-5 shadow-[0_24px_50px_rgb(11_22_38/0.16)] ${className}`}>{children}</div>
);

/** True while the element is on screen, so its animation starts when seen and replays on return. */
function useOnScreen() {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([e]) => { if (e.intersectionRatio >= 0.3) setSeen(true); else if (!e.isIntersecting) setSeen(false); }, { threshold: [0, 0.3] });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, seen];
}

export function Landing() {
  const [road, driving] = useOnScreen();
  const [notice, setNotice] = useState(0);
  const { brand_name: brand } = useSite();
  useTitle(`${brand}: a QR card that lets people ask you to move`);
  return (
    <>
      <section className="on-dark overflow-hidden bg-navy text-white">
        <div className={`${WRAP} grid items-center gap-12 pt-8 pb-10 md:grid-cols-[1.35fr_1fr] md:pt-6 md:pb-9`}>
          <div>
            <h1 className="text-[clamp(2.9rem,7.4vw,5.4rem)] leading-[0.95] text-white">Parked someone in? <span className="text-accent">Let them tell you.</span></h1>
            <p className="mt-6 max-w-[46ch] text-lg text-mist">A QR card for your windscreen. The person you are blocking scans it and asks you to move, without needing your phone number.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="primary" to="/register">Get a card for my vehicle<ArrowRight className="size-5" /></Button>
              <Button size="lg" variant="onDark" to="/pricing">See the price</Button>
            </div>
          </div>
          <div className="hidden justify-end md:flex"><div className="w-full max-w-[18rem] rotate-3 shadow-[0_30px_70px_rgb(0_0_0/0.55)]"><QrCard /></div></div>
        </div>
        <div className="kerb h-3" />
        <ParkingScene />
      </section>

      {/* Two halves of one screen, with the card on the line between them */}
      <section className="overflow-hidden lg:bg-[linear-gradient(90deg,var(--color-paper)_50%,var(--color-navy)_50%)]">
        <div className={`${WRAP} pt-16 md:pt-24 lg:pb-24`}>
          <h2 className="text-[clamp(2.3rem,5vw,4rem)] leading-[1.02] sm:max-lg:text-center lg:grid lg:grid-cols-2"><span className="lg:pr-[0.14em] lg:text-right">One scan, seen</span>{' '}<span className="lg:pl-[0.14em] lg:text-white">from both sides</span></h2>
          <div className="mt-10 grid lg:mt-16 lg:grid-cols-[1fr_15rem_1fr] lg:gap-x-12">
            <div className="grid content-start gap-7 max-lg:mx-auto max-lg:max-w-sm">
              <div className="lg:min-h-36">
                <h3 className="text-2xl">What the other driver sees</h3>
                <p className="mt-2 text-lg text-muted">The page opens in their browser with enough to be sure it is the right vehicle, and one clear button.</p>
              </div>
              <Screen className="border-navy" label="Example of the scan page: the vehicle, a ready-written message and an Ask to move button">
                <Plate value="MH12AB1234" />
                <p className="mt-3 text-lg font-semibold text-navy">Blue Tata Nexon</p>
                <p className="text-muted">Owner: Asha</p>
                <p className="mt-4 rounded-xl bg-paper px-4 py-3">Your vehicle is blocking my parking space. Please move it.</p>
                <div className="mt-4 rounded-xl bg-accent py-3 text-center font-semibold text-navy">Ask to move</div>
              </Screen>
            </div>
            <div className="relative z-10 mt-12 -mb-44 flex justify-center lg:my-0 lg:mt-44 lg:self-start">
              <span aria-hidden="true" className="absolute top-1/2 -left-12 hidden w-1/2 border-t-4 border-dashed border-navy lg:block" />
              <span aria-hidden="true" className="absolute top-1/2 -right-12 hidden w-1/2 border-t-4 border-dashed border-accent lg:block" />
              <div className="relative w-60 rounded-2xl shadow-[0_24px_60px_rgb(0_0_0/0.45)] ring-4 ring-accent"><QrCard /><span aria-hidden="true" className="scan-line" /></div>
            </div>
            <div className="on-dark max-lg:-mx-4 max-lg:bg-navy max-lg:px-4 max-lg:pt-56 max-lg:pb-16 sm:max-lg:-mx-6 sm:max-lg:px-6">
              <div className="grid content-start gap-7 max-lg:mx-auto max-lg:max-w-sm">
                <div className="lg:min-h-36">
                  <h3 className="text-2xl text-white">What you see</h3>
                  <p className="mt-2 text-lg text-mist">Their message, with replies ready to tap. Your answer appears on their screen, so they know you are coming.</p>
                </div>
                <Screen className="border-navy-3" label="Example of the owner's view: the message received and the reply On my way">
                  <div className="flex items-center justify-between gap-3"><Plate value="MH12AB1234" size="sm" /><span className="text-sm text-muted">just now</span></div>
                  <p className="mt-4 text-lg leading-snug text-navy">Your vehicle is blocking my parking space. Please move it.</p>
                  <div className="mt-4 flex flex-wrap gap-2 font-medium">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-white"><Check className="size-4 text-accent" strokeWidth={3} />On my way</span>
                    {['Coming in 5 minutes', 'Coming in 15 minutes', 'Already moved'].map((x) => <span key={x} className="rounded-full border border-line px-4 py-2">{x}</span>)}
                  </div>
                </Screen>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* One car from above, each notice pointing at the part it is about */}
      <section className="overflow-hidden bg-accent text-navy">
        <div className={`${WRAP} py-16 md:py-24`}>
          <div className="mx-auto max-w-3xl text-center">
            <h2 className={TITLE}>Useful even when you are parked perfectly</h2>
            <p className="mt-4 text-lg">Your QR card is not only for blocked cars. Anyone passing can scan it and warn you about something you would want to know.</p>
          </div>
          <div className="relative mt-6 lg:aspect-[1104/460]">
            <CarTurntable stops={NOTICES} active={notice} onStop={setNotice} className="block h-64 w-full overflow-visible sm:h-96 lg:absolute lg:inset-0 lg:h-full" />
            <ul className="relative mt-4 grid grid-cols-2 gap-3 lg:static lg:mt-0 lg:block">
              {NOTICES.map(({ Icon, title, text, place }, i) => (
                <li key={title} className={`rounded-2xl border-4 border-navy p-4 transition-colors duration-300 lg:absolute lg:w-[26.3%] lg:-translate-y-1/2 lg:p-5 ${i === notice ? 'bg-navy text-white' : 'bg-white text-navy'} ${place}`}>
                  <Icon className={`size-8 ${i === notice ? 'text-accent' : ''}`} strokeWidth={1.9} aria-hidden="true" />
                  <h3 className="mt-2 text-xl !text-current lg:text-2xl">{title}</h3>
                  <p className="mt-1">{text}</p>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-8 flex items-center justify-center gap-3 font-display text-xl leading-tight font-bold text-balance lg:mt-4"><QrCode className="size-7 shrink-0" aria-hidden="true" />Put your QR card on the front or the back glass</p>
          <ol className="mt-8 grid gap-6 border-t-4 border-navy pt-8 md:grid-cols-3 md:gap-8">
            {ALERT_STEPS.map(([Icon, title, text]) => (
              <li key={title} className="flex gap-4"><Icon className="mt-0.5 size-9 shrink-0" strokeWidth={1.8} aria-hidden="true" /><div><h3 className="text-2xl">{title}</h3><p className="mt-1 text-base">{text}</p></div></li>
            ))}
          </ol>
        </div>
      </section>

      {/* A road: winding on wide screens, straight down the side on small ones */}
      <section className="overflow-hidden bg-white">
        <div className={`${WRAP} py-16 md:py-24`}>
          <h2 className={TITLE}>How it works</h2>
          <div ref={road} className={`road relative mt-10 lg:mt-6 lg:aspect-[1152/540] ${driving ? 'is-driving' : ''}`}>
            <svg viewBox="0 0 1152 540" className="absolute inset-0 hidden size-full overflow-visible lg:block" fill="none" aria-hidden="true">
              <path d={ROAD} stroke="#0b1626" strokeWidth="84" />
              <path d={ROAD} stroke="#fff" strokeWidth="4" strokeDasharray="26 20" />
              {STEPS.map(([title], i) => (
                <g key={title} transform={`translate(${144 + 288 * i} ${i % 2 ? 390 : 130})`} style={{ '--stop': i }}>
                  <circle r="33" className="road-ring" stroke="#ffd21f" strokeWidth="6" />
                  <circle r="33" className="road-stop" fill="#ffd21f" stroke="#0b1626" strokeWidth="6" />
                  <text y="12" textAnchor="middle" fill="#0b1626" fontSize="35" fontWeight="700" fontFamily="Barlow Semi Condensed, sans-serif">{i + 1}</text>
                </g>
              ))}
              <g className="road-car"><g transform="scale(.8)"><path d="M64-20L170-44V8L64-8zM64 8L170-8V44L64 20z" fill="#fff" opacity=".16" /><Car fill="#ffd21f" /></g></g>
            </svg>
            <span aria-hidden="true" className="absolute -top-6 -bottom-12 left-0 w-16 overflow-hidden bg-navy lg:hidden">
              <span className="mx-auto block h-full w-1 bg-[repeating-linear-gradient(#fff_0_16px,transparent_16px_30px)]" />
              <svg viewBox="-34 -68 68 136" className="road-car-down absolute left-4 h-16 w-8"><g transform="rotate(90)"><Car fill="#ffd21f" /></g></svg>
            </span>
            <ol className="relative grid gap-12 lg:static lg:block">
              {STEPS.map(([title, text], i) => (
                <li key={title} style={{ '--stop': i }} className={`relative min-h-16 pl-22 lg:absolute lg:min-h-0 lg:w-[20%] lg:pl-0 ${STOPS[i]}`}>
                  <span aria-hidden="true" className="road-stop absolute top-0 left-2 grid size-12 place-items-center rounded-full bg-accent font-display text-2xl font-bold text-navy ring-4 ring-navy lg:hidden">{i + 1}</span>
                  <h3 className="road-title text-2xl">{title}</h3>
                  <p className="mt-1.5 text-base text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* A night road: a highway board, then road signs on posts */}
      <section className="on-dark overflow-hidden bg-navy text-white">
        <div className={`${WRAP} pt-16 md:pt-24`}>
          <div className="relative">
            <span aria-hidden="true" className="absolute top-0 left-[8%] hidden h-[70rem] w-3 bg-navy-3 lg:block" /><span aria-hidden="true" className="absolute top-0 right-[8%] hidden h-[70rem] w-3 bg-navy-3 lg:block" />
            <div className="relative rounded-2xl bg-[#1c4fa3] p-2">
              <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-7 rounded-xl border-[3px] border-white px-5 py-7 sm:px-9 sm:py-9">
                <h2 className={`${TITLE} max-w-[19ch] text-white`}>Reachable, without being exposed</h2>
                <div className="max-w-sm"><Plate value="MH12AB1234" size="lg" /><p className="mt-3 text-base">People see the registration number, make, model and colour, so they know they have the right vehicle.</p></div>
              </div>
            </div>
          </div>
          <ul className="relative mt-12 grid gap-x-5 sm:grid-cols-2 lg:mt-10 lg:grid-cols-4">
            {SIGNS.map(([Icon, forbids, title, text, height]) => (
              <li key={title} className={`relative flex flex-col items-center pb-10 lg:pb-16 ${height}`}>
                <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-3 -translate-x-1/2 bg-mist/70 lg:top-32" />
                <svg viewBox="0 0 120 120" className="relative size-36" aria-hidden="true">
                  <circle cx="60" cy="60" r="60" fill="#fff" />
                  <circle cx="60" cy="60" r={forbids ? 49 : 55} fill={forbids ? '#fff' : '#1c4fa3'} stroke={forbids ? '#d0261c' : 'none'} strokeWidth="13" />
                  <Icon x={34} y={34} size={52} color={forbids ? '#0b1626' : '#fff'} strokeWidth={2} />
                  {forbids && <path d="M26 26L94 94" stroke="#d0261c" strokeWidth="11" />}
                </svg>
                <div className="relative mt-3 w-full max-w-sm rounded-lg border-[3px] border-navy bg-white px-5 py-5 text-center ring-4 ring-white">
                  <h3 className="text-xl">{title}</h3>
                  <p className="mt-1.5 text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="kerb relative h-4" />
      </section>

      {/* Parking tickets */}
      <section className={`${WRAP} py-16 md:py-24`}>
        <h2 className={TITLE}>Questions people ask</h2>
        <div className="mt-10 grid items-start gap-5 md:grid-cols-2">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} className="ticket group rounded-lg">
              <summary className="flex min-h-28 list-none items-center rounded-lg font-display text-xl leading-tight font-bold text-navy focus-visible:-outline-offset-4 sm:text-2xl [&::-webkit-details-marker]:hidden">
                <span className="grid w-18 shrink-0 place-items-center"><Plus className="size-8 transition-transform group-open:rotate-45" strokeWidth={2.4} aria-hidden="true" /></span>
                <span className="px-5 py-5">{question}</span>
              </summary>
              <p className="pr-5 pb-6 pl-23 text-lg text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* The front of a car, with the card behind the glass */}
      <section className="on-dark overflow-hidden bg-navy-3 pt-16 text-white md:pt-24">
        <div className="mx-auto max-w-6xl px-3 sm:px-6">
          <div className="windscreen relative border-[10px] border-b-0 border-accent px-5 pt-14 pb-16 sm:px-10 md:border-[16px] md:border-b-0 md:px-14 md:pt-16">
            <div className="grid items-center gap-12 md:grid-cols-[1.35fr_1fr]">
              <div>
                <h2 className={`${TITLE} text-white`}>Put a card on your windscreen</h2>
                <ul className="mt-6 grid gap-3 text-lg">
                  {INCLUDED.map((x) => <li key={x} className="flex gap-3"><Check className="mt-1 size-5 shrink-0 text-accent" strokeWidth={3} aria-hidden="true" />{x}</li>)}
                </ul>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Button size="lg" variant="primary" to="/register">Register a vehicle<ArrowRight className="size-5" /></Button>
                  <Button size="lg" variant="onDark" to="/pricing">See the price</Button>
                </div>
              </div>
              <div className="flex justify-center md:justify-end"><div className="w-full max-w-[17rem] rotate-2 shadow-[0_24px_50px_rgb(0_0_0/0.45)]"><QrCard /></div></div>
            </div>
            <svg viewBox="0 0 1000 40" className="absolute inset-x-0 bottom-0 w-full" fill="none" stroke="#a9b8ca" strokeLinecap="round" aria-hidden="true"><path d="M120 38L430 14M560 38L870 14" strokeWidth="7" /></svg>
          </div>
        </div>
        <div aria-hidden="true" className="mx-auto flex max-w-[76rem] items-center justify-between gap-4 rounded-t-[2rem] bg-accent px-5 py-8 sm:px-10 md:rounded-t-[3.5rem] md:py-12">
          <span className="h-10 w-16 rounded-[1.2rem_0.5rem_1.2rem_0.5rem] border-4 border-navy bg-white sm:h-14 sm:w-36" />
          <Plate value="MH12AB1234" size="md" />
          <span className="h-10 w-16 rounded-[0.5rem_1.2rem_0.5rem_1.2rem] border-4 border-navy bg-white sm:h-14 sm:w-36" />
        </div>
      </section>
    </>
  );
}
