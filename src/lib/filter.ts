import type { Service } from "./booking";

/** Matches name, description or category, ignoring case. */
export function filterServices(services: Service[], query: string): Service[] {
  const q = query.trim().toLowerCase();
  if (!q) return services;
  return services.filter((s) => `${s.name} ${s.description} ${s.category}`.toLowerCase().includes(q));
}
