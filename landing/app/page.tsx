import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Problem from "@/components/Problem";
import Solution from "@/components/Solution";
import HowItWorks from "@/components/HowItWorks";
import UserBenefits from "@/components/UserBenefits";
import Verification from "@/components/Verification";
import Payment from "@/components/Payment";
import Dispute from "@/components/Dispute";
import TrustCenter from "@/components/TrustCenter";
import DashboardPreview from "@/components/DashboardPreview";
import Pricing from "@/components/Pricing";
import FAQ from "@/components/FAQ";
import CTA from "@/components/CTA";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-gray-900">
      <Navbar />
      <main>
        <Hero />
        <Problem />
        <Solution />
        <HowItWorks />
        <UserBenefits />
        <Verification />
        <Payment />
        <Dispute />
        <TrustCenter />
        <DashboardPreview />
        <Pricing />
        <FAQ />
        <CTA />
      </main>
      <Footer />
    </div>
  );
}
