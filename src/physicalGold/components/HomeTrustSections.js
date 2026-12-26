import * as pgTheme from "../theme";
import React from "react";
import {
  Alert,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

export const IBJA_CERTIFICATE_URL =
  "https://drive.google.com/file/d/1JXREXS8gMcjc292mMj043yDRG1ohzya8/view";
export const BENEFITS = [
  {
    icon: "shield-checkmark-outline",
    title: "BIS hallmark",
    detail: "Certified gold purity",
  },
  {
    icon: "cube-outline",
    title: "Insured delivery",
    detail: "Delivered in 2–3 days",
  },
  {
    icon: "lock-closed-outline",
    title: "Secure payments",
    detail: "Encrypted transactions",
  },
];

export const TEAM = [
  {
    name: "RadhaKrishna.T",
    role: "Co-Founder & CEO",
    img: require("../../../assets/team/radha.jpg"),
    linkedin: "https://www.linkedin.com/in/oxyradhakrishna/",
  },
  {
    name: "Ramadevi.T",
    role: "Co-Founder & CTO",
    img: require("../../../assets/team/rama.jpg"),
    linkedin: "https://www.linkedin.com/in/ramadevi-thatavarti/",
  },
  {
    name: "Subhash.S",
    role: "Co-Founder",
    img: require("../../../assets/team/subhash.jpg"),
    linkedin: "https://www.linkedin.com/in/ssure/",
  },
  {
    name: "Jagadeesh Chinnam",
    role: "AI Transformation Leader",
    img: require("../../../assets/team/jagadeesh.jpg"),
    linkedin: "https://www.linkedin.com/in/jc-cv/",
  },
  {
    name: "Snehalatha Reddy",
    role: "Co-Founder",
    img: require("../../../assets/team/sneha.jpg"),
    linkedin: "https://www.linkedin.com/in/sneha-soma-18681a19b/",
  },
  {
    name: "Yadavalli Srinivas",
    role: "Co-Founder",
    img: require("../../../assets/team/srinivas.jpg"),
    linkedin: "https://www.linkedin.com/in/yadavallisrinivas/",
  },
  {
    name: "Ramesh.R",
    role: "Co-Founder",
    img: require("../../../assets/team/ramesh.jpg"),
    linkedin: "https://www.linkedin.com/in/k-ramesh-reddy-a2150b15/",
  },
  {
    name: "Narendra Kumar",
    role: "Co-Founder",
    img: require("../../../assets/team/narendra.jpg"),
    linkedin:
      "https://www.linkedin.com/in/narendra-kumar-balijepalli-bb4a96129/",
  },
];

const GROUP = [
  {
    name: "AskOxy.ai",
    logo: require("../../../assets/group/askoxylogo.png"),
    href: "https://www.askoxy.ai/",
    dark: true,
  },
  {
    name: "OxyLoans",
    logo: require("../../../assets/group/oxyloanslogo.png"),
    href: "https://www.oxyloans.com/",
  },
  {
    name: "OxyBricks",
    logo: require("../../../assets/group/oxybrickslogo.png"),
    href: "https://www.oxybricks.world/",
    dark: true,
  },
  {
    name: "Oxyglobal.tech",
    logo: require("../../../assets/group/global-logo.png"),
    href: "https://www.oxyglobal.tech/",
    dark: true,
  },
  {
    name: "OXYFINSERV",
    logo: require("../../../assets/group/oxyfinservlogo-Cpr9-A3-NT.png"),
    href: "https://www.oxyfinserv.com/",
  },
  {
    name: "OXYCHAIN",
    logo: require("../../../assets/group/l5.png"),
    href: "http://bmv.money:2750/",
  },
  {
    name: "TVRK",
    logo: require("../../../assets/group/tv-white.png"),
    href: "https://tvradhakrishna.com/",
    dark: true,
  },
];

export const openInfoLink = (url) => {
  Linking.openURL(url).catch(() => Alert.alert("Unable to open link"));
};

export function InformationRow({
  title,
  detail,
  icon,
  image,
  onPress,
  last,
  role = "button",
  trailingIcon = "chevron-forward",
  expanded,
  accessibilityLabel,
}) {
  const content = (
    <>
      {image || (
        <View style={styles.rowIcon}>
          <Ionicons
            name={icon}
            size={19}
            color={pgTheme.colors.offer}
            importantForAccessibility="no"
          />
        </View>
      )}
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{title}</Text>
        {detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
      {onPress && (
        <Ionicons
          name={trailingIcon}
          size={16}
          color={pgTheme.colors.textMuted}
          importantForAccessibility="no"
        />
      )}
    </>
  );

  if (!onPress) {
    return (
      <View style={[styles.row, !last && styles.rowDivider]}>{content}</View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={
        accessibilityLabel || [title, detail].filter(Boolean).join(", ")
      }
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      android_ripple={{ color: pgTheme.colors.primaryBorder }}
      style={({ pressed }) => [
        styles.row,
        !last && styles.rowDivider,
        pressed && styles.pressed,
      ]}
    >
      {content}
    </Pressable>
  );
}

export function ShopBenefits() {
  return (
    <View style={styles.benefitStrip}>
      {BENEFITS.map(({ icon, title, detail }, index) => (
        <View key={title} style={styles.benefit}>
          <View style={styles.benefitIcon}>
            <Ionicons
              name={icon}
              size={20}
              color={pgTheme.colors.primary}
              importantForAccessibility="no"
            />
          </View>
          <Text style={styles.benefitTitle}>{title}</Text>
          <Text style={styles.benefitDetail}>{detail}</Text>
        </View>
      ))}
    </View>
  );
}

export function IbjaPartnerCard() {
  return (
    <View style={styles.certificate}>
      <InformationRow
        title="IBJA Platinum Partner"
        detail="View certificate"
        image={
          <Image
            source={require("../../../assets/ibja-partner.png")}
            style={styles.ibjaImage}
            resizeMode="contain"
          />
        }
        onPress={() => openInfoLink(IBJA_CERTIFICATE_URL)}
        accessibilityLabel="IBJA Platinum Partner, view certificate"
        role="link"
        trailingIcon="open-outline"
        last
      />
    </View>
  );
}

export function LeadershipTeam() {
  return TEAM.map((member, index) => (
    <InformationRow
      key={member.name}
      title={member.name}
      detail={member.role}
      image={
        <Image source={member.img} style={styles.portrait} resizeMode="cover" />
      }
      onPress={() => openInfoLink(member.linkedin)}
      accessibilityLabel={member.name + ", " + member.role + " on LinkedIn"}
      role="link"
      trailingIcon="open-outline"
      last={index === TEAM.length - 1}
    />
  ));
}

export function GroupCompanies() {
  return GROUP.map((company, index) => (
    <InformationRow
      key={company.name}
      title={company.name}
      image={
        <View style={[styles.groupMark, company.dark && styles.groupMarkDark]}>
          <Image
            source={company.logo}
            style={styles.groupLogo}
            resizeMode="contain"
          />
        </View>
      }
      onPress={() => openInfoLink(company.href)}
      accessibilityLabel={"Visit " + company.name}
      role="link"
      trailingIcon="open-outline"
      last={index === GROUP.length - 1}
    />
  ));
}

const styles = StyleSheet.create({
  benefitStrip: {
    flexDirection: "row",
    gap: pgTheme.space.sm,
    marginBottom: pgTheme.space.md,
  },
  benefit: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: pgTheme.colors.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.border,
  },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: pgTheme.colors.primaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  benefitTitle: {
    color: pgTheme.colors.text,
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 9,
  },
  benefitDetail: {
    color: pgTheme.colors.textMuted,
    fontSize: pgTheme.type.caption.fontSize,
    lineHeight: 15,
    textAlign: "center",
    marginTop: 3,
  },
  certificate: {
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: pgTheme.colors.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: 9,
    gap: 11,
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: pgTheme.colors.border,
  },
  pressed: { backgroundColor: pgTheme.colors.primaryTint },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: pgTheme.colors.primaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  rowCopy: { flex: 1 },
  rowTitle: {
    color: pgTheme.colors.text,
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "600",
  },
  detail: {
    color: pgTheme.colors.textMuted,
    fontSize: pgTheme.type.small.fontSize,
    marginTop: 2,
    lineHeight: 17,
  },
  ibjaImage: { width: 48, height: 44 },
  portrait: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  groupMark: {
    width: 72,
    height: 36,
    borderRadius: 7,
    padding: 5,
    backgroundColor: pgTheme.colors.primaryTint,
  },
  groupMarkDark: { backgroundColor: pgTheme.colors.chromeDeep },
  groupLogo: { width: "100%", height: "100%" },
});
