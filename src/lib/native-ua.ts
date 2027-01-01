const MARK = "LifeCityApp/"; // set in mobile/capacitor.config.json (ios.appendUserAgent)

/** Is this the iPhone app's user agent? Works on the server too. */
export function isNativeUserAgent(ua: string | null | undefined): boolean {
  return !!ua && ua.includes(MARK);
}
