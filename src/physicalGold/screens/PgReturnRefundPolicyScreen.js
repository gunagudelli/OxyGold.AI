import React from "react";
import PgPolicyPage, { PgPolicySection as Section, PgPolicyContact } from "../components/PgPolicyPage";

const PgReturnRefundPolicyScreen = ({ navigation }) => (
  <PgPolicyPage title="Return & Refund Policy" icon="return-down-back-outline" updated="Last Updated: October 2026" onBack={() => navigation.goBack()}>
    <Section title="1. No Returns">
      Gold and silver prices change with the market every day, so all
      purchases of physical gold and silver are final. Once an order is
      placed, it cannot be returned or exchanged.
    </Section>

    <Section title="2. No Refunds">
      We do not offer refunds on any gold or silver purchase once the
      order is placed.
    </Section>

    <Section title="3. Failed Payments">
      If your payment fails but money is debited from your account, it
      is automatically reversed to your original payment method by
      your bank or payment provider.
    </Section>

    <Section title="4. Before You Buy">
      Please check the product, weight, purity, price and delivery
      address carefully before placing your order.
    </Section>

    <Section
      title="5. Contact Us"
      contact={
        <PgPolicyContact name="OXYIDEAS TECHNOLOGIES PVT LTD">
          {"Email: support@askoxy.ai"}
          {"Phone: +91 81432 71103"}
        </PgPolicyContact>
      }
    >
      For any questions about your order, contact us:
    </Section>
  </PgPolicyPage>
);

export default PgReturnRefundPolicyScreen;
