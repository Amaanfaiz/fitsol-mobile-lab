import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type HostInstance,
  type ScrollViewInstance,
  type TextInputInstance,
} from "react-native";
import { Button, Card, Chip, EmptyState, ErrorState, Field, Loading } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { rememberConfirmed } from "@/lib/confirmed";
import { upcomingOpenDays } from "@/lib/dates";
import {
  bookingInputSchema,
  businessNow,
  fieldErrors,
  formatDate,
  formatDuration,
  formatPrice,
  type BookingField,
  type Service,
} from "@/lib/booking";
import { colors, radius, space, type } from "@/theme";

/** How many opening days to offer as chips (the server allows up to 60 days ahead). */
const DAYS_SHOWN = 14;

type Errors = Partial<Record<BookingField, string>>;
type ServiceState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; service: Service | null };
type Slots = { key: string; times: string[] } | { key: string; error: string };

const SLOT_TAKEN = "That time was just booked by someone else. Choose another time.";

export default function BookScreen() {
  const { serviceId } = useLocalSearchParams<{ serviceId: string }>();
  const router = useRouter();
  const [today] = useState(() => businessNow(new Date()).date);
  const days = upcomingOpenDays(today, DAYS_SHOWN);

  const [serviceState, setServiceState] = useState<ServiceState>({ status: "loading" });
  const [serviceAttempt, setServiceAttempt] = useState(0);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [slots, setSlots] = useState<Slots | null>(null);
  const [slotRefresh, setSlotRefresh] = useState(0);

  const nameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const notesRef = useRef<TextInputInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const alertRef = useRef<HostInstance>(null);
  // Synchronous guard against double submits (state updates land a render later).
  const submittingRef = useRef(false);
  // A booking request can finish after the user has left this screen; ignore its result then.
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Move focus only after the new errors have rendered, so the field is announced with its error.
  const [focusRequest, setFocusRequest] = useState<{ target: BookingField | "alert"; n: number } | null>(null);
  useEffect(() => {
    if (!focusRequest) return;
    const fields: Partial<Record<BookingField, TextInputInstance | null>> = {
      customerName: nameRef.current,
      customerEmail: emailRef.current,
      notes: notesRef.current,
    };
    const field = focusRequest.target === "alert" ? undefined : fields[focusRequest.target];
    if (field) {
      field.focus();
      return;
    }
    // Date, time and service problems: show the summary at the top and move focus to it.
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    const alert = alertRef.current;
    if (!alert) return;
    if (Platform.OS === "web") {
      const el = alert as unknown as HTMLElement;
      el.setAttribute("tabindex", "-1");
      el.focus();
    } else {
      AccessibilityInfo.sendAccessibilityEvent(alert, "focus");
    }
  }, [focusRequest]);

  // Load the service (from the same API as the list, so a stale link shows "not found").
  useEffect(() => {
    let active = true;
    api
      .listServices()
      .then((all) => active && setServiceState({ status: "ready", service: all.find((s) => s.id === serviceId) ?? null }))
      .catch((error: unknown) => {
        if (active) setServiceState({ status: "error", message: error instanceof ApiError ? error.message : "Service couldn’t be loaded." });
      });
    return () => {
      active = false;
    };
  }, [serviceId, serviceAttempt]);

  // Load free times whenever the date changes (or after a retry / slot clash).
  // "Loading" is derived from whether the result matches the current key, so no state is set
  // synchronously inside the effect.
  const slotKey = serviceId && date ? `${serviceId}|${date}|${slotRefresh}` : "";
  const slotsForKey = slots && slots.key === slotKey ? slots : null;
  const loadingTimes = slotKey !== "" && slotsForKey === null;
  const times = slotsForKey && "times" in slotsForKey ? slotsForKey.times : [];

  useEffect(() => {
    if (!slotKey) return;
    let active = true;
    const [sid, d] = slotKey.split("|");
    api
      .listTimes(sid, d)
      .then((list) => active && setSlots({ key: slotKey, times: list }))
      .catch((error: unknown) => {
        if (active) setSlots({ key: slotKey, error: error instanceof ApiError ? error.message : "Times couldn’t be loaded." });
      });
    return () => {
      active = false;
    };
  }, [slotKey]);

  function clearError(field: BookingField) {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function chooseDate(d: string) {
    setDate(d);
    setTime("");
    clearError("date");
    clearError("time");
  }

  function showErrors(errs: Errors, summary: string) {
    setErrors(errs);
    setFormError(summary);
    AccessibilityInfo.announceForAccessibility(summary);
    const target = (["customerName", "customerEmail", "notes"] as const).find((f) => errs[f]) ?? "alert";
    setFocusRequest((r) => ({ target, n: (r?.n ?? 0) + 1 }));
  }

  async function submit() {
    if (submittingRef.current) return;
    setFormError(null);
    const values = { customerName: name, customerEmail: email, serviceId: serviceId ?? "", date, time, notes };
    const parsed = bookingInputSchema(today).safeParse(values);
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error);
      const count = Object.keys(errs).length;
      showErrors(errs, `${count} ${count === 1 ? "thing needs" : "things need"} fixing before you can book.`);
      return;
    }

    // Inputs are locked while saving, so the result always matches what's on screen.
    submittingRef.current = true;
    setSubmitting(true);
    const result = await api.createBooking(parsed.data);
    submittingRef.current = false;
    if (!mountedRef.current) return;
    setSubmitting(false);

    switch (result.kind) {
      case "created": {
        const b = result.booking;
        const service = serviceState.status === "ready" ? serviceState.service : null;
        rememberConfirmed({ booking: b, serviceName: service?.name ?? b.serviceId });
        // Only the reference goes in the route: no names or emails in URLs or history.
        router.replace({ pathname: "/confirmation", params: { id: b.id } });
        return;
      }
      case "slot_taken":
        setTime("");
        setSlotRefresh((n) => n + 1);
        showErrors({ time: SLOT_TAKEN }, SLOT_TAKEN);
        return;
      case "invalid":
        showErrors(result.errors, "Some details need fixing before you can book.");
        return;
      case "error":
        setFormError(result.message);
        AccessibilityInfo.announceForAccessibility(result.message);
        return;
    }
  }

  if (serviceState.status === "loading") return <Loading label="Loading service…" />;
  if (serviceState.status === "error") {
    return (
      <View style={styles.padded}>
        <ErrorState
          message={serviceState.message}
          onRetry={() => {
            setServiceState({ status: "loading" });
            setServiceAttempt((n) => n + 1);
          }}
        />
      </View>
    );
  }
  const service = serviceState.service;
  if (!service) {
    return (
      <View style={styles.padded}>
        <EmptyState
          title="Service not found"
          body="This service isn’t available any more."
          action={<Button label="Back to services" variant="secondary" onPress={() => router.replace("/")} />}
        />
      </View>
    );
  }

  let timeHint = "Choose a date first.";
  if (loadingTimes) timeHint = "Loading available times…";
  else if (slotsForKey && "error" in slotsForKey) timeHint = slotsForKey.error;
  else if (date && times.length === 0) timeHint = "No times left on this date. Try another day.";
  else if (date) timeHint = `${times.length} ${times.length === 1 ? "time" : "times"} available on ${formatDate(date)}.`;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: `Book: ${service.name}` }} />
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {formError && (
          <View ref={alertRef} style={styles.alert} accessibilityRole="alert" accessibilityLiveRegion="assertive">
            <Text style={styles.alertText}>{formError}</Text>
          </View>
        )}

        <Card>
          <Text style={styles.category}>{service.category.toUpperCase()}</Text>
          <Text style={type.heading}>{service.name}</Text>
          <Text style={type.small}>
            {formatPrice(service.pricePence)} · {formatDuration(service.durationMin)}
          </Text>
        </Card>
        {errors.serviceId && (
          <View style={styles.section}>
            <Text style={styles.errorText}>{errors.serviceId} This service may no longer be available.</Text>
            <Button label="Back to services" variant="secondary" onPress={() => router.replace("/")} />
          </View>
        )}

        <View style={styles.section}>
          <Text style={type.heading} accessibilityRole="header">
            1. Date
          </Text>
          <Text style={type.small}>Monday to Saturday.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Date">
            {days.map((d) => (
              <Chip
                key={d}
                label={formatDate(d).replace(/ \d{4}$/, "")}
                accessibilityLabel={formatDate(d)}
                selected={d === date}
                disabled={submitting}
                onPress={() => chooseDate(d)}
              />
            ))}
          </ScrollView>
          {errors.date && <Text style={styles.errorText}>{errors.date}</Text>}
        </View>

        <View style={styles.section}>
          <Text style={type.heading} accessibilityRole="header">
            2. Time
          </Text>
          <Text style={type.small} accessibilityLiveRegion="polite">
            {timeHint}
          </Text>
          {slotsForKey && "error" in slotsForKey && (
            <Button label="Try again" variant="secondary" onPress={() => setSlotRefresh((n) => n + 1)} />
          )}
          {loadingTimes ? null : (
            <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Time">
              {times.map((t) => (
                <Chip
                  key={t}
                  label={t}
                  selected={t === time}
                  disabled={submitting}
                  onPress={() => {
                    setTime(t);
                    clearError("time");
                    if (formError === SLOT_TAKEN) setFormError(null);
                  }}
                />
              ))}
            </View>
          )}
          {errors.time && <Text style={styles.errorText}>{errors.time}</Text>}
        </View>

        <View style={styles.section}>
          <Text style={type.heading} accessibilityRole="header">
            3. Your details
          </Text>
          <Field
            ref={nameRef}
            label="Full name"
            value={name}
            editable={!submitting}
            onChangeText={(v) => {
              setName(v);
              clearError("customerName");
            }}
            error={errors.customerName}
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
          />
          <Field
            ref={emailRef}
            label="Email"
            value={email}
            editable={!submitting}
            onChangeText={(v) => {
              setEmail(v);
              clearError("customerEmail");
            }}
            error={errors.customerEmail}
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            onSubmitEditing={() => notesRef.current?.focus()}
          />
          <Field
            ref={notesRef}
            label="Notes"
            optional
            value={notes}
            editable={!submitting}
            onChangeText={(v) => {
              setNotes(v);
              clearError("notes");
            }}
            error={errors.notes}
            multiline
            numberOfLines={3}
            style={styles.notes}
          />
        </View>

        <Button label="Book appointment" busyLabel="Saving booking…" busy={submitting} onPress={() => void submit()} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  padded: { padding: space.lg },
  content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 2 },
  section: { gap: space.sm },
  chips: { gap: space.sm, paddingVertical: space.xs },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  category: { fontSize: 12, fontWeight: "600", color: colors.brand700, letterSpacing: 0.5 },
  errorText: { fontSize: 14, color: colors.danger600 },
  alert: { backgroundColor: colors.danger50, borderRadius: radius.md, padding: space.md, borderWidth: 1, borderColor: colors.danger600 },
  alertText: { color: colors.danger600, fontSize: 15 },
  notes: { minHeight: 96, paddingTop: space.md, textAlignVertical: "top" },
});
