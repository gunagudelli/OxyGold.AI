import React from "react";
import PgPolicyPage, { PgPolicySection as Section, PgPolicyContact } from "../components/PgPolicyPage";

// Same text as the website (oxygold src/PhysicalGold/ShippingPolicy.tsx) — keep the two in sync.
const PgShippingPolicyScreen = ({ navigation }) => (
  <PgPolicyPage title="Shipping Policy" icon="cube-outline" updated="Last Updated: January 2024" onBack={() => navigation.goBack()}>
    <Section title="1. Shipping Coverage">
      {"We currently ship across India. All orders are processed and shipped from our secure facility in Hyderabad, Telangana."}
    </Section>
    <Section title="2. Shipping Charges">
      {"• Free Shipping: On all orders above ₹50,000\n• Standard Shipping: ₹200 for orders below ₹50,000\n• All shipments are fully insured at no additional cost"}
    </Section>
    <Section title="3. Delivery Timeline">
      {"Standard delivery times:\n\n• Metro Cities: 2-3 business days\n• Other Cities: 3-5 business days\n• Remote Areas: 5-7 business days\n\nNote: Delivery times are estimates and may vary due to unforeseen circumstances."}
    </Section>
    <Section title="4. Order Processing">
      {"Orders are processed within 24 hours of payment confirmation. You will receive a tracking number via email and SMS once your order is shipped."}
    </Section>
    <Section title="5. Shipping Partners">
      {"We work with trusted courier partners including Blue Dart, FedEx, and DHL to ensure safe and timely delivery of your precious jewellery."}
    </Section>
    <Section title="6. Insurance">
      {"All shipments are fully insured for the declared value. In the rare event of loss or damage during transit, we will process a full refund or replacement."}
    </Section>
    <Section title="7. Delivery Requirements">
      {"• Signature required upon delivery\n• Valid ID proof must be presented\n• Recipient must match the order details\n• Undelivered packages will be returned to our facility"}
    </Section>
    <Section title="8. Tracking Your Order">
      {"You can track your order using the tracking number provided via email/SMS. For any shipping queries, contact our customer support team."}
    </Section>
    <Section title="9. Contact Us" contact={<PgPolicyContact name="OXYIDEAS PARTNERS LLP">{"Email: support@oxygold.ai"}{"Phone: +91 81432 71103"}</PgPolicyContact>} />
  </PgPolicyPage>
);

export default PgShippingPolicyScreen;
