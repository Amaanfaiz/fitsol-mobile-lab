import { MAX_DAYS_AHEAD, addDays, isOpenDay } from "./booking";

/** The next `count` opening days from `today` (inclusive), skipping Sundays and staying inside the booking window. */
export function upcomingOpenDays(today: string, count: number): string[] {
  const days: string[] = [];
  for (let i = 0; days.length < count && i <= MAX_DAYS_AHEAD; i++) {
    const d = addDays(today, i);
    if (isOpenDay(d)) days.push(d);
  }
  return days;
}
