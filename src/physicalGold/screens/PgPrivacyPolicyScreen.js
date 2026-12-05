import React from "react";
import PgPolicyPage, { PgPolicySection as Section, PgPolicyContact } from "../components/PgPolicyPage";

const PgPrivacyPolicyScreen = ({ navigation }) => (
  <PgPolicyPage title="Privacy Policy" icon="shield-checkmark-outline" updated="Last Updated: January 2024" onBack={() => navigation.goBack()}>
    <Section title="1. Information We Collect">
      We collect information that you provide directly to us, including:
      {"\n"}• Personal identification information (Name, email address,
      phone number){"\n"}• Delivery address and billing information
      {"\n"}• Payment information (processed securely through our
      payment partners){"\n"}• Transaction history and purchase records
    </Section>

    <Section title="2. How We Use Your Information">
      We use the information we collect to:{"\n"}• Process and fulfill
      your orders{"\n"}• Communicate with you about your orders and
      account{"\n"}• Send you promotional materials (with your consent)
      {"\n"}• Improve our services and customer experience{"\n"}• Comply
      with legal obligations
    </Section>

    <Section title="3. Information Sharing">
      We do not sell, trade, or rent your personal information to third
      parties. We may share your information with:{"\n"}• Service
      providers who assist in our operations (payment processors,
      delivery partners){"\n"}• Legal authorities when required by law
      {"\n"}• Business partners with your explicit consent
    </Section>

    <Section title="4. Data Security">
      We implement industry-standard security measures to protect your
      personal information. All payment transactions are encrypted
      using SSL technology. However, no method of transmission over the
      internet is 100% secure.
    </Section>

    <Section title="5. Your Rights">
      You have the right to:{"\n"}• Access your personal information
      {"\n"}• Correct inaccurate information{"\n"}• Request deletion of
      your information{"\n"}• Opt-out of marketing communications
      {"\n"}• Withdraw consent at any time
    </Section>

    <Section title="6. Cookies">
      We use cookies to enhance your browsing experience, analyze site
      traffic, and personalize content. You can control cookie
      preferences through your browser settings.
    </Section>

    <Section
      title="7. Contact Us"
      contact={
        <PgPolicyContact name="OXYIDEAS TECHNOLOGIES PVT LTD">
          {"Email: support@askoxy.ai"}
          {"Phone: +91 81432 71103"}
        </PgPolicyContact>
      }
    >
      If you have any questions about this Privacy Policy, please
      contact us at:
    </Section>
  </PgPolicyPage>
);

export default PgPrivacyPolicyScreen;
