import { forwardRef, useId, type ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from "react-native";
import { TOUCH, colors, radius, space, type } from "@/theme";

/** Primary or secondary button with a 48px touch target and a visible pressed state. */
export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  busyLabel,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  busy?: boolean;
  busyLabel?: string;
}) {
  const primary = variant === "primary";
  return (
    <Pressable
      role="button"
      aria-disabled={disabled || busy}
      aria-busy={busy}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        pressed && (primary ? styles.buttonPrimaryPressed : styles.buttonSecondaryPressed),
        (disabled || busy) && styles.buttonDisabled,
      ]}
    >
      {busy && <ActivityIndicator color={primary ? colors.surface : colors.brand600} />}
      <Text style={[styles.buttonText, { color: primary ? colors.surface : colors.brand600 }]}>
        {busy && busyLabel ? busyLabel : label}
      </Text>
    </Pressable>
  );
}

/**
 * Labelled text input with an error message that screen readers read with the field:
 * on iOS/Android through the accessibility hint, on the web through aria-describedby and
 * aria-invalid (React Native Web does not pass the hint on to the DOM).
 */
export const Field = forwardRef<
  TextInputInstance,
  TextInputProps & { label: string; error?: string; hint?: string; optional?: boolean }
>(function Field({ label, error, hint, optional, style, ...input }, ref) {
  const description = [hint, error].filter(Boolean).join(". ");
  const baseId = useId();
  const hintId = hint ? `${baseId}-hint` : undefined;
  const errorId = error ? `${baseId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ");
  // These props are web-only, so they are not in React Native's TextInput types.
  const webA11y = Platform.OS === "web" ? ({ "aria-describedby": describedBy || undefined, "aria-invalid": !!error } as object) : {};
  return (
    <View style={styles.field}>
      <Text style={type.label}>
        {label}
        {optional && <Text style={styles.optional}> (optional)</Text>}
      </Text>
      {hint && (
        <Text id={hintId} style={type.small}>
          {hint}
        </Text>
      )}
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={description || undefined}
        {...webA11y}
        placeholderTextColor={colors.inkMuted}
        style={[styles.input, !!error && styles.inputError, style]}
        {...input}
      />
      {error && (
        <Text id={errorId} style={styles.errorText} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
});

/** A selectable option (date or time). Selected state is shown by colour, border and a tick. */
export function Chip({
  label,
  accessibilityLabel,
  selected,
  disabled = false,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  // React Native Web's Pressable reacts to Enter only; radios are also chosen with Space on the web.
  const webKeys =
    Platform.OS === "web"
      ? ({
          onKeyDown: (e: { key: string; preventDefault: () => void }) => {
            if (e.key === " " && !disabled) {
              e.preventDefault();
              onPress();
            }
          },
        } as object)
      : {};
  return (
    <Pressable
      {...webKeys}
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      aria-label={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && !selected && styles.chipPressed,
        disabled && styles.chipDisabled,
      ]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {selected ? "✓ " : ""}
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

/** Loading, empty and error states, the same shape on every screen. */
export function Loading({ label }: { label: string }) {
  return (
    <View style={styles.state} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator size="large" color={colors.brand600} />
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={[styles.state, styles.errorBox]} accessibilityRole="alert">
      <Text style={[type.body, { color: colors.danger600, textAlign: "center" }]}>{message}</Text>
      <Button label="Try again" variant="secondary" onPress={onRetry} />
    </View>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <View style={[styles.state, styles.emptyBox]}>
      <Text style={type.heading}>{title}</Text>
      <Text style={[type.small, { textAlign: "center" }]}>{body}</Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH,
    borderRadius: radius.sm,
    paddingHorizontal: space.xl,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  buttonPrimary: { backgroundColor: colors.brand600 },
  buttonPrimaryPressed: { backgroundColor: colors.brand700 },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brand600 },
  buttonSecondaryPressed: { backgroundColor: colors.brand50 },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { fontSize: 16, fontWeight: "600" },
  field: { gap: space.xs },
  optional: { fontWeight: "400", color: colors.inkMuted },
  input: {
    minHeight: TOUCH,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  inputError: { borderColor: colors.danger600, borderWidth: 2 },
  errorText: { fontSize: 14, color: colors.danger600 },
  chip: {
    minHeight: TOUCH,
    minWidth: 72,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  chipDisabled: { opacity: 0.6 },
  chipSelected: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  chipPressed: { backgroundColor: colors.brand50 },
  chipText: { fontSize: 15, color: colors.ink, fontWeight: "500" },
  chipTextSelected: { color: colors.surface, fontWeight: "700" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  state: { alignItems: "center", gap: space.md, padding: space.xl },
  errorBox: { backgroundColor: colors.danger50, borderRadius: radius.lg },
  emptyBox: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong, borderRadius: radius.lg },
});
