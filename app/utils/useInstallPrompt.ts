import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  detectDevice,
  isStandalone,
  type BeforeInstallPromptEvent,
  type Device,
} from "~/utils/pwa";

/**
 * Chrome fires `beforeinstallprompt` early, often before React has mounted, so
 * the event is caught at module scope and shared through a tiny store.
 * root.tsx imports this file (via NavBar), so it is listening on every page.
 */
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Hold it back so our own button can open it.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedNow = true;
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface InstallPrompt {
  /** Null on the server and for the first paint, which can't know the device. */
  device: Device | null;
  /** Opened from the home screen, or added to it during this visit. */
  isInstalled: boolean;
  /** Android and desktop Chrome can open the install dialog for us. */
  canPrompt: boolean;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
}

export function useInstallPrompt(): InstallPrompt {
  const canPrompt = useSyncExternalStore(subscribe, () => deferredPrompt !== null, () => false);
  const justInstalled = useSyncExternalStore(subscribe, () => installedNow, () => false);
  const [device, setDevice] = useState<Device | null>(null);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    setDevice(detectDevice(navigator));
    setStandalone(isStandalone());
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return "unavailable";
    const event = deferredPrompt;
    try {
      await event.prompt();
      return (await event.userChoice).outcome;
    } catch {
      return "unavailable";
    } finally {
      // Each event works once. Chrome sends another if they can still install.
      if (deferredPrompt === event) deferredPrompt = null;
      emit();
    }
  }, []);

  const isInstalled = standalone || justInstalled;
  return { device, isInstalled, canPrompt: canPrompt && !isInstalled, promptInstall };
}
