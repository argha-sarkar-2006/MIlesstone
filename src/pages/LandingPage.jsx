import React from "react";
import { Navbar } from "../components/Navbar/Navbar";
import { Hero } from "../components/Hero/Hero";
import { Problem } from "../components/Problem/Problem";
import { Solution } from "../components/Solution/Solution";
import { HowItWorks } from "../components/HowItWorks/HowItWorks";
import { UserBenefits } from "../components/UserBenefits/UserBenefits";
import { Verification } from "../components/Verification/Verification";
import { Payment } from "../components/Payment/Payment";
import { Dispute } from "../components/Dispute/Dispute";
import { TrustCenter } from "../components/TrustCenter/TrustCenter";
import { DashboardPreview } from "../components/DashboardPreview/DashboardPreview";
import { Pricing } from "../components/Pricing/Pricing";
import { FAQ } from "../components/FAQ/FAQ";
import { CTA } from "../components/CTA/CTA";
import { Footer } from "../components/Footer/Footer";

export function LandingPage({ onLaunchDemo }) {
  const scrollTo = (selector) => {
    const el = document.querySelector(selector);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="ms-landing-root" style={{ overflowX: "hidden" }}>
      <Navbar onLogin={onLaunchDemo} onGetStarted={onLaunchDemo} />
      <main>
        <Hero onGetStarted={onLaunchDemo} />
        <Problem />
        <Solution />
        <HowItWorks onExplore={() => scrollTo("#for-freelancers")} />
        <UserBenefits onGetStarted={onLaunchDemo} />
        <Verification onExplore={() => scrollTo("#payment")} />
        <Payment onLearnMore={() => scrollTo("#disputes")} />
        <Dispute onExplore={() => scrollTo("#trust-center")} />
        <TrustCenter onVisitTrust={() => scrollTo("#platform-preview")} />
        <DashboardPreview onExplore={onLaunchDemo} />
        <Pricing onGetStarted={onLaunchDemo} />
        <FAQ onContact={() => scrollTo("#get-started")} />
        <CTA onCreateWorkspace={onLaunchDemo} />
      </main>
      <Footer />
    </div>
  );
}
