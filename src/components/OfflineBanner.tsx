interface OfflineBannerProps {
  lastSyncedAt?: string | null;
}

/**
 * Offline caching works silently in the background; per user preference,
 * no "no internet" banner or notice is shown in the UI.
 */
export function OfflineBanner(_props: OfflineBannerProps) {
  return null;
}
