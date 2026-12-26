import React from "react";
import PgPolicyPage, { PgPolicySection as Section, PgPolicyContact } from "../components/PgPolicyPage";

// Same text as the website (oxygold src/PhysicalGold/PrivacyPolicy.tsx) — keep the two in sync.
const PgPrivacyPolicyScreen = ({ navigation }) => (
  <PgPolicyPage title="Privacy Policy" icon="shield-checkmark-outline" updated="Last Updated: September 2026" onBack={() => navigation.goBack()}>
    <Section title="1. Information We Collect">
      {"We collect information that you provide directly to us, including:\n\n• Personal identification information (Name, email address, phone number)\n• Delivery address and billing information\n• Payment information (processed securely through our payment partners)\n• Transaction history and purchase records\n\nWe may also collect information generated through your use of our website and services, such as device, browser, IP address, and usage information, where applicable and necessary for providing and securing our services.\n\nWe collect and process personal data only for specified purposes communicated to you and in accordance with applicable law, including the Digital Personal Data Protection Act, 2023 (\"DPDP Act\") and applicable rules made thereunder.\n\nWhere personal data is collected directly from you, the applicable notice will provide information necessary to understand the personal data being processed and the purpose for which it is processed."}
    </Section>
    <Section title="2. How We Use Your Information">
      {"We use the information we collect to:\n\n• Process and fulfill your orders\n• Communicate with you about your orders and account\n• Send you promotional materials with your consent, where consent is required\n• Improve our services and customer experience\n• Comply with legal obligations\n• Prevent fraud, misuse, unauthorized activity, and security incidents\n• Provide customer support and manage returns, exchanges, refunds, and related services\n\nWhere processing is based on consent, consent will be obtained through clear affirmative action after the applicable notice. Consent will be free, specific, informed, unconditional, and unambiguous.\n\nWhere consent is required for a separate or additional purpose, OxyGold will obtain such consent separately through an appropriate mechanism."}
    </Section>
    <Section title="3. Information Sharing">
      {"We do not sell, trade, or rent your personal information to third parties.\n\nWe may share your information with:\n\n• Service providers who assist in our operations, including payment processors and delivery partners\n• Other authorized service providers where required to provide our services\n• Legal authorities when required or permitted by law\n• Business partners where such sharing is permitted and the required consent or other lawful basis is available\n\nPersonal data shared with service providers will be limited to what is necessary for the relevant service or purpose and will be handled in accordance with applicable law and appropriate safeguards.\n\nWe may also disclose personal data where required by law, lawful order, regulatory requirement, or other legally authorized direction."}
    </Section>
    <Section title="4. Data Security">
      {"We implement reasonable technical and organisational measures to protect your personal information against unauthorized access, disclosure, alteration, loss, or other applicable security risks.\n\nAll payment transactions are encrypted using SSL technology where supported by our payment partners. However, no method of transmission over the internet is 100% secure.\n\nWhere a personal data breach occurs, OxyGold will take measures required under applicable law, including applicable requirements relating to notification of affected Data Principals and the Data Protection Board."}
    </Section>
    <Section title="5. Your Rights">
      {"Subject to applicable law and the conditions prescribed under the DPDP Act, you may have the right to:\n\n• Access information about your personal data and its processing\n• Correct, complete, or update inaccurate or incomplete personal data\n• Request erasure of personal data where applicable\n• Withdraw consent where processing is based on consent\n• Obtain grievance redressal\n• Nominate another individual, where applicable under law\n• Opt out of promotional or marketing communications where applicable\n\nWhere you have provided consent for processing, you may withdraw that consent through the available mechanism. Withdrawal of consent will not affect the lawfulness of processing carried out before the withdrawal.\n\nWhere withdrawal of consent affects processing that is necessary to provide a requested service and no other lawful basis is available, OxyGold may be unable to continue that service to the extent affected.\n\nRequests relating to your rights, correction, erasure, withdrawal of consent, or privacy grievances may be submitted using the contact details provided in Section 7."}
    </Section>
    <Section title="6. Cookies">
      {"We use cookies and similar technologies to enhance your browsing experience, analyze site traffic, maintain website functionality, and personalize content where applicable.\n\nWhere cookies or similar technologies involve processing of personal data, such processing will be carried out for specified purposes and in accordance with applicable law.\n\nWhere consent is required, the applicable consent will be obtained through an appropriate mechanism. You may also control certain cookie preferences through your browser settings, subject to the functionality of the website."}
    </Section>
    <Section title="7. Contact Us" contact={<PgPolicyContact name="OXYIDEAS PARTNERS LLP">{"Email: support@oxygold.ai"}{"Phone: +91 81432 71103"}</PgPolicyContact>}>
      {"If you have any questions about this Privacy Policy, the processing of your personal data, your Data Principal rights, withdrawal of consent, correction or erasure requests, or privacy-related grievances, please contact us at:"}
    </Section>
  </PgPolicyPage>
);

export default PgPrivacyPolicyScreen;
