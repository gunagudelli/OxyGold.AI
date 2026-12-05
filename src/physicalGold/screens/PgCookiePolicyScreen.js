import React from "react";
import PgPolicyPage, { PgPolicySection as Section, PgPolicyContact } from "../components/PgPolicyPage";

const PgCookiePolicyScreen = ({ navigation }) => (
  <PgPolicyPage title="Cookie Policy" icon="settings-outline" updated="Last Updated: January 2024" onBack={() => navigation.goBack()}>
    <Section title="1. What Are Cookies?">
      Cookies are small text files that are placed on your device when
      you visit our website. They help us provide you with a better
      experience by remembering your preferences and understanding how
      you use our site.
    </Section>

    <Section title="2. Types of Cookies We Use">
      Essential Cookies{"\n"}These cookies are necessary for the website
      to function properly. They enable basic functions like page
      navigation, secure areas access, and shopping cart functionality.
      {"\n\n"}Performance Cookies{"\n"}These cookies help us understand
      how visitors interact with our website by collecting and
      reporting information anonymously. This helps us improve our
      website's performance.{"\n\n"}Functional Cookies{"\n"}These
      cookies enable enhanced functionality and personalization, such
      as remembering your preferences, language settings, and login
      details.{"\n\n"}Marketing Cookies{"\n"}These cookies track your
      browsing habits to deliver advertisements that are relevant to
      you and your interests. They also help measure the effectiveness
      of advertising campaigns.
    </Section>

    <Section title="3. How We Use Cookies">
      We use cookies to:{"\n"}• Keep you signed in to your account
      {"\n"}• Remember your shopping cart items{"\n"}• Understand and
      save your preferences for future visits{"\n"}• Analyze site
      traffic and usage patterns{"\n"}• Personalize content and
      advertisements{"\n"}• Improve website functionality and user
      experience
    </Section>

    <Section title="4. Third-Party Cookies">
      We may use third-party services like Google Analytics, payment
      gateways, and social media platforms that also set cookies. These
      third parties have their own privacy policies and cookie
      policies.
    </Section>

    <Section title="5. Managing Cookies">
      You can control and manage cookies in several ways:{"\n"}•
      Browser Settings: Most browsers allow you to refuse or accept
      cookies through their settings{"\n"}• Delete Cookies: You can
      delete cookies that have already been set{"\n"}• Opt-Out: You can
      opt-out of third-party cookies through their respective websites
      {"\n\n"}Note: Disabling cookies may affect the functionality of
      our website and limit your access to certain features.
    </Section>

    <Section title="6. Cookie Duration">
      Cookies may be:{"\n"}• Session Cookies: Temporary cookies that
      expire when you close your browser{"\n"}• Persistent Cookies:
      Remain on your device for a set period or until you delete them
    </Section>

    <Section title="7. Updates to This Policy">
      We may update this Cookie Policy from time to time. Any changes
      will be posted on this page with an updated revision date.
    </Section>

    <Section
      title="8. Contact Us"
      contact={
        <PgPolicyContact name="OXYKART TECHNOLOGIES PVT LTD">
          {"Email: support@askoxy.ai"}
          {"Phone: +91 81432 71103"}
        </PgPolicyContact>
      }
    >
      If you have questions about our use of cookies, please contact
      us:
    </Section>
  </PgPolicyPage>
);

export default PgCookiePolicyScreen;
