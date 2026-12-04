import * as pgTheme from "../theme";
import React, { useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import PgLayout from "../components/PgLayout";
import { GroupCompanies, InformationRow, LeadershipTeam, openInfoLink } from "../components/HomeTrustSections";

const OFFICES = [
  { name: "OXYIDEAS PARTNERS LLP", address: "CC-03, Indu Fortune Fields, KPHB, Hyderabad, Telangana 500085" },
  { name: "AI Research Center", address: "Entrance D, SE02 Concourse, Miyapur Metro Station, Hyderabad, Telangana 500049" },
];

export default function PgAboutScreen({ navigation }) {
  const { bottom } = useSafeAreaInsets();
  const [expanded, setExpanded] = useState(null);
  const showTeam = expanded === "team";
  const showCompanies = expanded === "companies";

  return (
    <PgLayout title="About OXYGOLD.AI" showBack onBack={() => navigation.goBack()} hideCart hideBottomBar>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}>
        <View style={styles.brand}>
          <Image
            source={require("../../../assets/logo-header.png")}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="OXYGOLD.AI"
            accessible
          />
        </View>
        <Text style={styles.intro}>Hallmarked gold jewellery, gold coins and bars, and silver delivered to your door.</Text>

        <Text style={styles.heading} accessibilityRole="header">Contact us</Text>
        <View style={styles.panel}>
          <InformationRow
            icon="call-outline"
            title="+91 81432 71103"
            accessibilityLabel="Call OXYGOLD.AI support"
            role="link"
            onPress={() => openInfoLink("tel:+918143271103")}
          />
          <InformationRow
            icon="mail-outline"
            title="support@oxygold.ai"
            accessibilityLabel="Email OXYGOLD.AI support"
            role="link"
            onPress={() => openInfoLink("mailto:support@oxygold.ai")}
            last
          />
        </View>

        <Text style={styles.heading} accessibilityRole="header">Company</Text>
        <View style={styles.panel}>
          <InformationRow
            icon="people-outline"
            title="Leadership team"
            expanded={showTeam}
            trailingIcon={showTeam ? "chevron-up" : "chevron-down"}
            onPress={() => setExpanded(showTeam ? null : "team")}
          />
          {showTeam && <View style={styles.expanded}><LeadershipTeam /></View>}
          <InformationRow
            icon="business-outline"
            title="Group companies"
            expanded={showCompanies}
            trailingIcon={showCompanies ? "chevron-up" : "chevron-down"}
            onPress={() => setExpanded(showCompanies ? null : "companies")}
            last={!showCompanies}
          />
          {showCompanies && <View style={styles.expanded}><GroupCompanies /></View>}
        </View>

        <Text style={styles.heading} accessibilityRole="header">Offices</Text>
        <View style={styles.panel}>
          {OFFICES.map(({ name, address }, index) => (
            <InformationRow
              key={name}
              icon="location-outline"
              title={name}
              detail={address}
              last={index === OFFICES.length - 1}
            />
          ))}
        </View>
        <Text style={styles.copyright}>© 2026 OxyGold by OXYIDEAS PARTNERS LLP</Text>
      </ScrollView>
    </PgLayout>
  );
}

const styles = StyleSheet.create({
  content: { padding: pgTheme.space.lg },
  brand: { backgroundColor: pgTheme.colors.chrome, borderRadius: 14, minHeight: 76, alignItems: "center", justifyContent: "center" },
  logo: { width: 168, height: 29, maxWidth: "90%" },
  intro: { color: pgTheme.colors.textMuted, fontSize: pgTheme.type.label.fontSize, lineHeight: 21, marginTop: 14 },
  heading: { color: pgTheme.colors.text, fontSize: pgTheme.type.title.fontSize, fontWeight: "700", marginTop: pgTheme.space.xl, marginBottom: 9 },
  panel: { borderWidth: 1, borderColor: pgTheme.colors.border, borderRadius: 14, overflow: "hidden" },
  expanded: { backgroundColor: pgTheme.colors.bgSubtle, paddingStart: pgTheme.space.md },
  copyright: { color: pgTheme.colors.textMuted, fontSize: pgTheme.type.caption.fontSize, lineHeight: 16, textAlign: "center", marginTop: 20 },
});
