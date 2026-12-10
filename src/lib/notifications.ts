/**
 * Safe wrappers around the browser Notification API.
 *
 * Safari on iPhone/iPad does not define `Notification` in a normal tab (only in
 * Home Screen web apps on iOS/iPadOS 16.4+). Touching the global directly throws
 * "ReferenceError: Can't find variable: Notification" and crashes the page.
 *
 * Every use of the Notification API in this app must go through this file.
 */

export type NotificationPermissionState = NotificationPermission | "unsupported";

export function isNotificationSupported(): boolean {
    return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationPermission(): NotificationPermissionState {
    if (!isNotificationSupported()) return "unsupported";
    try {
        return window.Notification.permission;
    } catch {
        return "unsupported";
    }
}

/**
 * Ask the user for permission. iOS only allows this from a user gesture, so
 * call it only from a click/tap handler, never from render or useEffect.
 */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
    if (!isNotificationSupported()) return "unsupported";
    try {
        const current = window.Notification.permission;
        if (current !== "default") return current;
        return await window.Notification.requestPermission();
    } catch {
        return "unsupported";
    }
}

/** Show a local notification. Returns false if it could not be shown. */
export function showNotification(title: string, options?: NotificationOptions): boolean {
    if (getNotificationPermission() !== "granted") return false;
    try {
        new window.Notification(title, options);
        return true;
    } catch {
        return false;
    }
}

/** Whether the browser can receive Web Push (service worker + PushManager + Notification). */
export function isPushSupported(): boolean {
    return (
        isNotificationSupported() &&
        typeof navigator !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window
    );
}
