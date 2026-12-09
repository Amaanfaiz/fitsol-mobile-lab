import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colors } from "@/theme";

/** Three screens in a stack: services → book → confirmation. */
export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.brand600,
          headerTitleStyle: { color: colors.ink, fontWeight: "600" },
          contentStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Stack.Screen name="index" options={{ title: "FITSOL Services" }} />
        <Stack.Screen name="book/[serviceId]" options={{ title: "Book" }} />
        <Stack.Screen name="confirmation" options={{ title: "Booked", headerBackVisible: false, gestureEnabled: false }} />
      </Stack>
    </>
  );
}
