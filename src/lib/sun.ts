// Where the sun is for the player's real local time, so the 3D city's light follows their day: sunrise in the east,
// a high sun at midday, warm golden light and a sunset in the west, then night. The app doesn't know where the player
// is, only their clock and time zone, so the day length comes from the date (about 40° latitude, longer days in summer)
// and the hemisphere from the time zone; midday is shifted an hour later while daylight saving time is on.

export type SunState = {
  /** Sun height above the horizon in radians (negative at night). */
  elevation: number;
  /** Compass direction of the sun in radians: 0 = east, π/2 = south, π = west. */
  azimuth: number;
  /** 1 in full daylight, 0 at night. */
  day: number;
  /** Warm light around sunrise and sunset (0 … 1). */
  gold: number;
  /** 1 at full night, 0 by day (twilight in between). */
  night: number;
};

const DAY_MIN = 24 * 60;
const wrap = (m: number) => ((m % DAY_MIN) + DAY_MIN) % DAY_MIN;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Minutes since local midnight. */
export function localMinutes(d: Date = new Date()): number {
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
}

const SOUTH_ZONES = /^(Australia\/|Antarctica\/|Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Noumea)|America\/(Argentina|Santiago|Sao_Paulo|Montevideo|Asuncion|Lima|La_Paz)|Africa\/(Johannesburg|Maputo|Harare|Windhoek|Lusaka|Gaborone|Maseru|Mbabane)|Indian\/(Mauritius|Reunion))/;

/** Whether this browser's time zone is south of the equator (daylight saving in January, or a known southern zone). */
export function southern(d: Date = new Date(), timeZone?: string): boolean {
  const y = d.getFullYear();
  const jan = new Date(y, 0, 1).getTimezoneOffset();
  const jul = new Date(y, 6, 1).getTimezoneOffset();
  if (jan !== jul) return jan < jul; // clocks go forward in January: southern summer
  let tz = timeZone;
  if (!tz) {
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      tz = "";
    }
  }
  return SOUTH_ZONES.test(tz ?? "");
}

/** Whether daylight saving time is on at `d` in this browser's time zone. */
function dst(d: Date): boolean {
  const y = d.getFullYear();
  const standard = Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset());
  return d.getTimezoneOffset() < standard;
}

/** Sunrise and sunset (minutes since local midnight) for the date `d`. */
export function sunTimes(d: Date = new Date(), south = southern(d)): { rise: number; set: number } {
  const start = new Date(d.getFullYear(), 0, 1);
  const doy = Math.floor((d.getTime() - start.getTime()) / 86_400_000);
  // Day length at about 40° latitude: ~9.3 h at the winter solstice to ~14.7 h in midsummer.
  const season = Math.sin((2 * Math.PI * (doy - 80)) / 365) * (south ? -1 : 1);
  const half = ((12 + 2.7 * season) / 2) * 60;
  const noon = 12 * 60 + 10 + (dst(d) ? 60 : 0);
  return { rise: noon - half, set: noon + half };
}

const RISE_AZ = 0;
const SET_AZ = (140 * Math.PI) / 180;

/** The sun for `minutes` since local midnight, given that day's sunrise and sunset. */
export function sunAt(minutes: number, rise: number, set: number): SunState {
  const m = wrap(minutes);
  const dayLen = set - rise;
  // Higher sun on long days (summer), lower on short ones.
  const peak = (32 + (dayLen / 60 - 9.3) * 5.5) * (Math.PI / 180);
  let elevation: number;
  let p: number; // 0 at sunrise, 1 at sunset (by day); beyond those at night
  if (m >= rise && m <= set) {
    p = (m - rise) / dayLen;
    elevation = peak * Math.sin(Math.PI * p);
  } else {
    const nightLen = DAY_MIN - dayLen;
    const since = wrap(m - set); // minutes since sunset
    const q = since / nightLen;
    elevation = -0.9 * Math.sin(Math.PI * q);
    p = 1 + q;
  }
  // By day from the east through the south to the south-west, the side the default view looks from (south-south-east),
  // so the faces the player sees catch the morning and evening light (the map has no real compass). At night it doesn't
  // matter: the moon lights the city.
  const azimuth = RISE_AZ + (SET_AZ - RISE_AZ) * Math.min(1, Math.max(0, p));
  const deg = elevation * (180 / Math.PI);
  const day = smooth(-7, 7, deg);
  const night = 1 - smooth(-10, 2, deg);
  const gold = smooth(-6, 0, deg) * (1 - smooth(5, 16, deg));
  return { elevation, azimuth, day, gold, night };
}

/** The sun right now in this browser's time zone. `override` (minutes since midnight) previews another time. */
export function sunNow(override?: number | null, d: Date = new Date()): SunState & { minutes: number } {
  const minutes = override ?? localMinutes(d);
  const south = southern(d);
  const { rise, set } = sunTimes(d, south);
  return { ...sunAt(minutes, rise, set), minutes };
}

/** "19:30" or "7:30" → minutes since midnight; null when it isn't a time. */
export function parseClock(s: string | null | undefined): number | null {
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec((s ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}
