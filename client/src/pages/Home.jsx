import Header from "../components/Header.jsx";
import HeroSlider from "../components/HeroSlider.jsx";
import ServicesSection from "../components/ServicesSection.jsx";
import VehicleQRSection from "../components/VehicleQRSection.jsx";
import WhyChooseSection from "../components/WhyChooseSection.jsx";
import PricingSection from "../components/PricingSection.jsx";
import JoinSection from "../components/JoinSection.jsx";
import Footer from "../components/Footer.jsx";

const Home = () => {
  return (
    <>
      <Header />
      <main>
        <HeroSlider />
        <ServicesSection />
        <VehicleQRSection />
        <WhyChooseSection />
        <PricingSection />
        <JoinSection />
      </main>
      <Footer />
    </>
  );
};

export default Home;
