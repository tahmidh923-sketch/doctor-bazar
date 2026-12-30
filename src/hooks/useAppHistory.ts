import { useCallback, useEffect, useRef } from 'react';
import {
  createHomeHistoryState,
  createOverlayHistoryState,
  createRootHistoryState,
  createTabHistoryState,
  isAppHistoryState,
  shouldAllowExit,
} from '../utils/appHistory';

let overlaySeq = 0;

function nextOverlayId(prefix: string): string {
  overlaySeq += 1;
  return `${prefix}_${Date.now()}_${overlaySeq}`;
}

interface UseDashboardHistoryOptions<T extends string> {
  scope: string;
  homeTab: T;
  tab: T;
  setTabState: (next: T) => void;
  setDrawerOpenState?: (open: boolean) => void;
  onExitPrompt?: () => void;
}

/**
 * Coordinates browser history for dashboard tabs, mobile drawer, and a double-back exit guard
 * so pressing Back inside a section/drawer navigates back inside the app instead of exiting.
 */
export function useDashboardHistory<T extends string>({
  scope,
  homeTab,
  tab,
  setTabState,
  setDrawerOpenState,
  onExitPrompt,
}: UseDashboardHistoryOptions<T>) {
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const setTabStateRef = useRef(setTabState);
  setTabStateRef.current = setTabState;

  const setDrawerOpenStateRef = useRef(setDrawerOpenState);
  setDrawerOpenStateRef.current = setDrawerOpenState;

  const onExitPromptRef = useRef(onExitPrompt);
  onExitPromptRef.current = onExitPrompt;

  const drawerOverlayIdRef = useRef<string | null>(null);
  const lastExitPromptAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Avoid double-pushing in React StrictMode or on re-renders when already inside this scope.
    if (!isAppHistoryState(window.history.state, scope)) {
      window.history.replaceState(createRootHistoryState(scope), '', window.location.href);
      window.history.pushState(createHomeHistoryState(scope, homeTab), '', window.location.href);
    }

    const handlePopState = (event: PopStateEvent) => {
      const nextState = event.state;
      if (!isAppHistoryState(nextState, scope)) {
        return;
      }

      if (nextState.kind === 'overlay') {
        if (nextState.overlayId && nextState.overlayId === drawerOverlayIdRef.current) {
          setDrawerOpenStateRef.current?.(true);
        }
        return;
      }

      if (nextState.kind === 'tab' || nextState.kind === 'home') {
        drawerOverlayIdRef.current = null;
        setDrawerOpenStateRef.current?.(false);
        const nextTab = (nextState.tab || homeTab) as T;
        if (nextTab !== tabRef.current) {
          setTabStateRef.current(nextTab);
        }
        return;
      }

      if (nextState.kind === 'root') {
        drawerOverlayIdRef.current = null;
        setDrawerOpenStateRef.current?.(false);

        if (tabRef.current !== homeTab) {
          setTabStateRef.current(homeTab);
          window.history.pushState(createHomeHistoryState(scope, homeTab), '', window.location.href);
          return;
        }

        const decision = shouldAllowExit(lastExitPromptAtRef.current, Date.now());
        if (decision.allowExit) {
          // Let the browser proceed naturally out of the app.
          window.history.back();
          return;
        }

        lastExitPromptAtRef.current = decision.nextPromptAt;
        window.history.pushState(createHomeHistoryState(scope, homeTab), '', window.location.href);
        onExitPromptRef.current?.();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [scope, homeTab]);

  const navigateTab = useCallback(
    (nextTab: T, options?: { closeDrawer?: boolean }) => {
      const closingDrawer = Boolean(options?.closeDrawer && drawerOverlayIdRef.current);

      if (closingDrawer) {
        drawerOverlayIdRef.current = null;
        setDrawerOpenStateRef.current?.(false);

        if (nextTab === tabRef.current) {
          if (isAppHistoryState(window.history.state, scope) && window.history.state.kind === 'overlay') {
            window.history.back();
          }
          return;
        }

        setTabStateRef.current(nextTab);
        if (typeof window !== 'undefined') {
          // Replace the drawer entry so pressing Back goes to the previous tab, not back into the drawer.
          window.history.replaceState(createTabHistoryState(scope, nextTab), '', window.location.href);
        }
        return;
      }

      if (nextTab === tabRef.current) {
        return;
      }

      setTabStateRef.current(nextTab);
      if (typeof window !== 'undefined') {
        const state =
          nextTab === homeTab && !isAppHistoryState(window.history.state, scope)
            ? createHomeHistoryState(scope, nextTab)
            : createTabHistoryState(scope, nextTab);
        window.history.pushState(state, '', window.location.href);
      }
    },
    [scope, homeTab],
  );

  const openDrawer = useCallback(() => {
    setDrawerOpenStateRef.current?.(true);
    if (typeof window === 'undefined') return;
    if (drawerOverlayIdRef.current) return;
    const id = nextOverlayId('drawer');
    drawerOverlayIdRef.current = id;
    window.history.pushState(createOverlayHistoryState(scope, id, tabRef.current), '', window.location.href);
  }, [scope]);

  const closeDrawer = useCallback(() => {
    setDrawerOpenStateRef.current?.(false);
    if (typeof window === 'undefined') return;
    const id = drawerOverlayIdRef.current;
    if (!id) return;
    drawerOverlayIdRef.current = null;
    if (
      isAppHistoryState(window.history.state, scope) &&
      window.history.state.kind === 'overlay' &&
      window.history.state.overlayId === id
    ) {
      window.history.back();
    }
  }, [scope]);

  return { navigateTab, openDrawer, closeDrawer };
}

/**
 * Gives any modal/dialog a real history entry so Android/browser Back closes only the modal
 * instead of leaving the current screen or exiting the app.
 */
export function useOverlayBackClose(open: boolean, onClose: () => void, prefix = 'modal') {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const overlayIdRef = useRef<string | null>(null);
  const closedByPopRef = useRef(false);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;

    const currentScope = isAppHistoryState(window.history.state)
      ? window.history.state.scope
      : 'app';
    const currentTab = isAppHistoryState(window.history.state)
      ? window.history.state.tab
      : undefined;

    const id = nextOverlayId(prefix);
    overlayIdRef.current = id;
    closedByPopRef.current = false;

    window.history.pushState(
      createOverlayHistoryState(currentScope, id, currentTab),
      '',
      window.location.href,
    );

    const handlePopState = () => {
      const state = window.history.state;
      if (isAppHistoryState(state) && state.kind === 'overlay' && state.overlayId === id) {
        return;
      }
      if (overlayIdRef.current === id) {
        closedByPopRef.current = true;
        overlayIdRef.current = null;
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      const stillActive = overlayIdRef.current === id;
      const popped = closedByPopRef.current;
      overlayIdRef.current = null;
      closedByPopRef.current = false;

      if (
        stillActive &&
        !popped &&
        isAppHistoryState(window.history.state) &&
        window.history.state.kind === 'overlay' &&
        window.history.state.overlayId === id
      ) {
        window.history.back();
      }
    };
  }, [open, prefix]);
}
