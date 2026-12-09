import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Platform, ScrollView, StyleSheet, Text, View, type TextInstance } from "react-native";
import { Button } from "@/components/ui";
import { formatDate, isValidDate } from "@/lib/booking";
import { colors, radius, space, type } from "@/theme";

type Params = { id: string; service: string; date: string; time: string; name: string; email: string };

export default function ConfirmationScreen() {
  const p = useLocalSearchParams<Params>();
  const router = useRouter();
  const headingRef = useRef<TextInstance>(null);

  // Move screen-reader focus to the heading, like the web lab's form does.
  useEffect(() => {
    const heading = headingRef.current;
    if (!heading) return;
    if (Platform.OS === "web") {
      // React Native Web renders a DOM element and has no sendAccessibilityEvent.
      const el = heading as unknown as HTMLElement;
      el.setAttribute("tabindex", "-1");
      el.focus();
    } else {
      AccessibilityInfo.sendAccessibilityEvent(heading, "focus");
    }
  }, []);

  if (!p.id) {
    return (
      <View style={styles.content}>
        <Text style={type.body}>There’s no booking to show.</Text>
        <Button label="Back to services" onPress={() => router.replace("/")} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.panel}>
        <Text ref={headingRef} style={styles.title} accessibilityRole="header">
          Booking received
        </Text>
        <Text style={type.body}>Reference {p.id}. It’s pending until a member of staff confirms it.</Text>
        <View style={styles.rows}>
          <Row label="Service" value={p.service} />
          <Row label="When" value={`${isValidDate(p.date) ? formatDate(p.date) : p.date} at ${p.time}`} />
          <Row label="Customer" value={`${p.name} (${p.email})`} />
        </View>
      </View>
      <Button label="Book another service" onPress={() => router.replace("/")} />
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={type.small}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.xl },
  panel: {
    backgroundColor: colors.success50,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.success700,
    padding: space.xl,
    gap: space.md,
  },
  title: { fontSize: 22, fontWeight: "700", color: colors.success700 },
  rows: { gap: space.md, marginTop: space.sm },
  row: { gap: 2 },
  value: { fontSize: 16, fontWeight: "600", color: colors.ink },
});
