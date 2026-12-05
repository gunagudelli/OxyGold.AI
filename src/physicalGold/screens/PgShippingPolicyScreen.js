import React from "react";
import PgPolicyPage, { PgPolicySection as Section, PgPolicyContact } from "../components/PgPolicyPage";

const PgShippingPolicyScreen = ({ navigation }) => (
  <PgPolicyPage title="Shipping Policy" icon="cube-outline" updated="Last Updated: October 2026" onBack={() => navigation.goBack()}>
    <Section title="1. Shipping Coverage">
      We deliver gold and silver products across India.
    </Section>

    <Section title="2. Delivery Time">
      Orders are delivered within 2–3 business days.
    </Section>

    <Section title="3. Delivery Fee">
      The delivery fee, if any, is shown in your order summary at
      checkout before you pay.
    </Section>

    <Section title="4. Our Delivery Partner">
      Our trusted delivery partner will deliver your order safely to
      your doorstep.
    </Section>

    <Section title="5. Order Processing">
      Orders are processed after payment confirmation. You will
      receive updates via SMS and email once your order is on its way.
    </Section>

    <Section title="6. Delivery Requirements">
      • Signature required upon delivery{"\n"}• Valid ID proof must be
      presented{"\n"}• Recipient must match the order details
    </Section>

    <Section title="7. Tracking Your Order">
      You can track your order from the "My Orders" section in the
      app. For any delivery queries, contact our customer support team.
    </Section>

    <Section
      title="8. Contact Us"
      contact={
        <PgPolicyContact name="OXYIDEAS TECHNOLOGIES PVT LTD">
          {"Email: support@askoxy.ai"}
          {"Phone: +91 81432 71103"}
        </PgPolicyContact>
      }
    />
  </PgPolicyPage>
);

export default PgShippingPolicyScreen;
