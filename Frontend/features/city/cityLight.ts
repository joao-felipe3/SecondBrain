export type CityLightPeriod = 'dawn' | 'day' | 'dusk' | 'night';

export function cityLightPeriodForHour(hour: number): CityLightPeriod {
  if (hour >= 6 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}
