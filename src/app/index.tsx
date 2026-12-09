import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Button, EmptyState, ErrorState, Loading } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { formatDuration, formatPrice, type Service } from "@/lib/booking";
import { filterServices } from "@/lib/filter";
import { TOUCH, colors, radius, space, type } from "@/theme";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; services: Service[] };

export default function ServicesScreen() {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .listServices()
      .then((services) => active && setState({ status: "ready", services }))
      .catch((error: unknown) => {
        if (!active) return;
        setState({ status: "error", message: error instanceof ApiError ? error.message : "Services couldn’t be loaded." });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const shown = useMemo(() => (state.status === "ready" ? filterServices(state.services, query) : []), [state, query]);

  if (state.status === "loading") return <Loading label="Loading services…" />;
  if (state.status === "error") {
    return (
      <View style={styles.padded}>
        <ErrorState message={state.message} onRetry={retry} />
      </View>
    );
  }
  if (state.services.length === 0) {
    return (
      <View style={styles.padded}>
        <EmptyState title="No services yet" body="Nothing is available to book right now. Please check back later." />
      </View>
    );
  }

  return (
    <FlatList
      data={shown}
      keyExtractor={(s) => s.id}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={styles.header}>
          {api.mode === "demo" && (
            <Text style={styles.demo} accessibilityRole="text">
              Demo mode: sample data on this device only.
            </Text>
          )}
          <Text style={type.small}>Choose a service to book a time.</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search, e.g. backup or website"
            placeholderTextColor={colors.inkMuted}
            accessibilityLabel="Search services"
            autoCorrect={false}
            returnKeyType="search"
            style={styles.search}
          />
          <Text style={type.small} accessibilityLiveRegion="polite">
            {shown.length} of {state.services.length} services
          </Text>
        </View>
      }
      ListEmptyComponent={
        <EmptyState
          title="No matches"
          body={`No service matches “${query.trim()}”.`}
          action={<Button label="Clear search" variant="secondary" onPress={() => setQuery("")} />}
        />
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${formatPrice(item.pricePence)}, ${formatDuration(item.durationMin)}`}
          accessibilityHint="Opens booking for this service"
          onPress={() => router.push({ pathname: "/book/[serviceId]", params: { serviceId: item.id } })}
          style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        >
          <Text style={styles.category}>{item.category.toUpperCase()}</Text>
          <Text style={type.heading}>{item.name}</Text>
          <Text style={type.small}>{item.description}</Text>
          <View style={styles.cardFooter}>
            <Text style={styles.price}>
              {formatPrice(item.pricePence)} <Text style={type.small}>· {formatDuration(item.durationMin)}</Text>
            </Text>
            <Text style={styles.cta}>Book ›</Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  padded: { padding: space.lg },
  list: { padding: space.lg, gap: space.md },
  header: { gap: space.sm, marginBottom: space.xs },
  demo: {
    backgroundColor: colors.brand50,
    color: colors.brand700,
    padding: space.sm,
    borderRadius: radius.sm,
    fontSize: 14,
  },
  search: {
    minHeight: TOUCH,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.xs,
  },
  cardPressed: { backgroundColor: colors.brand50, borderColor: colors.brand600 },
  category: { fontSize: 12, fontWeight: "600", color: colors.brand700, letterSpacing: 0.5 },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: space.sm },
  price: { fontSize: 16, fontWeight: "700", color: colors.ink },
  cta: { fontSize: 16, fontWeight: "600", color: colors.brand600 },
});
