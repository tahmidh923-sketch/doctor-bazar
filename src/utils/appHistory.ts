export type AppHistoryKind = 'root' | 'home' | 'tab' | 'overlay';

export interface AppHistoryState {
  __bharaNav: true;
  kind: AppHistoryKind;
  scope: string;
  tab?: string;
  overlayId?: string;
}

export function isAppHistoryState(raw: unknown, expectedScope?: string): raw is AppHistoryState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const candidate = raw as Partial<AppHistoryState>;
  if (candidate.__bharaNav !== true) return false;
  if (
    candidate.kind !== 'root' &&
    candidate.kind !== 'home' &&
    candidate.kind !== 'tab' &&
    candidate.kind !== 'overlay'
  ) {
    return false;
  }
  if (typeof candidate.scope !== 'string' || !candidate.scope) return false;
  if (expectedScope && candidate.scope !== expectedScope) return false;
  return true;
}

export function createRootHistoryState(scope: string): AppHistoryState {
  return { __bharaNav: true, kind: 'root', scope };
}

export function createHomeHistoryState(scope: string, tab: string): AppHistoryState {
  return { __bharaNav: true, kind: 'home', scope, tab };
}

export function createTabHistoryState(scope: string, tab: string): AppHistoryState {
  return { __bharaNav: true, kind: 'tab', scope, tab };
}

export function createOverlayHistoryState(
  scope: string,
  overlayId: string,
  tab?: string,
): AppHistoryState {
  return { __bharaNav: true, kind: 'overlay', scope, overlayId, tab };
}

export function shouldAllowExit(
  lastPromptAt: number | null,
  now: number,
  windowMs = 2000,
): { allowExit: boolean; nextPromptAt: number } {
  if (lastPromptAt !== null && now - lastPromptAt <= windowMs && now >= lastPromptAt) {
    return { allowExit: true, nextPromptAt: lastPromptAt };
  }
  return { allowExit: false, nextPromptAt: now };
}
