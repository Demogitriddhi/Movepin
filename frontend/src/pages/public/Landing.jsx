import { ArrowRight, EyeOff, MapPinHouse, PhoneOff, ShieldCheck } from 'lucide-react';
import { QrCard } from '../../components/brand.jsx';
import { Button, Plate } from '../../components/ui.jsx';
import { useSite } from '../../context/SiteContext.jsx';
import { useTitle } from '../../hooks/useApi.js';

const STEPS = [
  ['Register your vehicle', 'Add your bike, car or truck and pay the annual subscription.'],
  ['Get your QR code', 'Download it straight away. We courier a printed card to your address.'],
  ['Put it on the windscreen', 'Anyone you are blocking scans it with a phone camera. They need no app and no account.'],
  ['Hear about it at once', 'You get their message, reply in a tap, and go and move your vehicle.'],
];
const PRIVACY = [
  [PhoneOff, 'Your number stays with you', 'People ask you to call back, or send a message. Your number appears only if you choose to allow direct calls.'],
  [MapPinHouse, 'Your address is for the courier only', 'It is printed on the envelope that brings your card and shown nowhere else.'],
  [EyeOff, 'You choose the name shown', 'Show your full name, your first name only, or no name.'],
  [ShieldCheck, 'You can switch it off', 'Turn a QR code off in one tap, or replace it. The old code stops working immediately.'],
];

export function Landing() {
  const { brand_name: brand } = useSite();
  useTitle(`${brand}: a QR card that lets people ask you to move`);
  return (
    <>
      <section className="on-dark overflow-hidden bg-navy text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-10 pb-16 sm:px-6 md:grid-cols-[1.25fr_1fr] md:pt-16 md:pb-24">
          <div>
            <h1 className="text-[clamp(2.7rem,7.2vw,4.9rem)] leading-[0.98] text-white">Parked someone in? Let them tell you.</h1>
            <p className="mt-6 max-w-[46ch] text-lg text-mist">A QR card for your windscreen. The person you are blocking scans it and asks you to move, without needing your phone number.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="primary" to="/register">Get a card for my vehicle<ArrowRight className="size-5" /></Button>
              <Button size="lg" variant="onDark" to="/pricing">See the price</Button>
            </div>
          </div>
          <div className="relative flex justify-center md:justify-end">
            <div className="rotate-3 shadow-[0_30px_70px_rgb(0_0_0/0.55)]"><QrCard /></div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-2 md:py-24">
        <div>
          <h2 className="text-4xl">What the other driver sees</h2>
          <p className="mt-3 max-w-[48ch] text-lg text-muted">The page opens in their browser with enough to be sure it is the right vehicle, and one clear button.</p>
        </div>
        <div className="mx-auto w-full max-w-sm rounded-[1.8rem] border-[7px] border-navy bg-white p-5" aria-label="Example of the scan page">
          <Plate value="MH12AB1234" size="lg" />
          <p className="mt-3 text-lg font-semibold text-navy">Blue Tata Nexon</p>
          <p className="text-muted">Owner: Asha</p>
          <p className="mt-4 rounded-xl bg-paper px-4 py-3">Your vehicle is blocking my parking space. Please move it.</p>
          <div className="mt-4 rounded-xl bg-lime py-3 text-center font-semibold text-navy">Ask to move</div>
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
          <h2 className="text-4xl">How it works</h2>
          <ol className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="border-t-4 border-navy pt-4">
                <span className="font-display text-lg font-bold text-muted">{i + 1}</span>
                <h3 className="mt-1 text-xl">{title}</h3><p className="mt-1.5 text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <h2 className="max-w-[18ch] text-4xl">Reachable, without being exposed</h2>
        <div className="mt-10 grid gap-x-12 gap-y-9 md:grid-cols-2">
          {PRIVACY.map(([Icon, title, text]) => (
            <div key={title} className="flex gap-4"><Icon className="mt-0.5 size-7 shrink-0 text-navy" strokeWidth={1.7} /><div><h3 className="text-xl">{title}</h3><p className="mt-1 max-w-[52ch] text-muted">{text}</p></div></div>
          ))}
        </div>
        <Button className="mt-12" size="lg" to="/register">Register a vehicle<ArrowRight className="size-5" /></Button>
      </section>
    </>
  );
}
