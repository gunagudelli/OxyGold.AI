import React from "react";
import PgPolicyPage, { PgPolicySection as Section } from "../components/PgPolicyPage";

const PgTermsScreen = ({ navigation }) => (
  <PgPolicyPage title="Terms & Conditions" icon="document-text-outline" onBack={() => navigation.goBack()}>
    <Section title="1. Introduction">
      Welcome to our platform. By purchasing physical gold from our
      application, you agree to the following terms and conditions.
    </Section>

    <Section title="2. Product Information">
      • All gold products sold are 24K / 22K certified and sourced from
      trusted vendors.{"\n"}• Product weight, purity, and price details
      are clearly mentioned before purchase.{"\n"}• Prices are subject to
      change based on live market rates.
    </Section>

    <Section title="3. Pricing & Payment">
      • Gold prices are dynamic and may change at any time.{"\n"}• Final
      price will be confirmed at the time of order placement.{"\n"}•
      Payments can be made via supported payment methods (UPI, Card, Net
      Banking, etc.).{"\n"}• Applicable taxes (GST) will be included in
      the final amount.
    </Section>

    <Section title="4. Order Confirmation">
      • Once the payment is successful, your order will be confirmed.
      {"\n"}• You will receive an order confirmation via app notification
      or email.
    </Section>

    <Section title="5. Delivery">
      • Gold and silver will be delivered to your selected address.{"\n"}•
      Orders are delivered within 2–3 business days by our delivery
      partner.
    </Section>

    <Section title="6. Cancellation">
      • Orders cannot be cancelled once placed.
    </Section>

    <Section title="7. Returns & Refunds">
      • All gold and silver purchases are final — there are no returns
      or refunds.{"\n"}• If a payment fails but money is debited, it is
      automatically reversed by your bank or payment provider.
    </Section>

    <Section title="8. KYC & Compliance">
      • PAN verification may be required for purchases above ₹50,000.
      {"\n"}• Users must provide accurate personal details as per
      government regulations.
    </Section>

    <Section title="9. Risk Disclaimer">
      • Gold prices fluctuate based on market conditions.{"\n"}• The
      platform is not responsible for any loss due to price changes.
    </Section>

    <Section title="10. User Responsibilities">
      • Ensure correct delivery address and contact details.{"\n"}•
      Maintain confidentiality of account credentials.
    </Section>

    <Section title="11. Limitation of Liability">
      • The platform shall not be liable for any indirect or consequential
      losses.
    </Section>

    <Section title="12. Changes to Terms">
      • We reserve the right to update these terms at any time.{"\n"}•
      Continued use of the platform means acceptance of updated terms.
    </Section>

    <Section title="13. Contact">
      For any queries or support, please contact our support team.
    </Section>
  </PgPolicyPage>
);

export default PgTermsScreen;
