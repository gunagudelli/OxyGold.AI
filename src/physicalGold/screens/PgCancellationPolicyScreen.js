import React from "react";
import PgPolicyPage, { PgPolicySection as Section, PgPolicyContact } from "../components/PgPolicyPage";

const PgCancellationPolicyScreen = ({ navigation }) => (
  <PgPolicyPage title="Cancellation Policy" icon="close-circle-outline" updated="Last Updated: October 2026" onBack={() => navigation.goBack()}>
    <Section title="1. No Cancellation">
      Once an order is placed, it cannot be cancelled. Gold and silver
      are bought at the live market price at the time of your order,
      so every order is final.
    </Section>

    <Section title="2. Before You Place an Order">
      Please check the product, weight, purity, price and delivery
      address carefully before confirming your order.
    </Section>

    <Section
      title="3. Contact Us"
      contact={
        <PgPolicyContact name="OXYKART TECHNOLOGIES PVT LTD">
          {"Email: support@askoxy.ai"}
          {"Phone: +91 81432 71103"}
          {"Hours: Monday - Saturday, 9:00 AM - 6:00 PM IST"}
        </PgPolicyContact>
      }
    >
      For any questions about your order:
    </Section>
  </PgPolicyPage>
);

export default PgCancellationPolicyScreen;
