import api from './api';
import { getNotificationPermission, isPushSupported, requestNotificationPermission } from './notifications';

const DEFAULT_VAPID_PUBLIC_KEY = 'BCv55S8xcKsRoymSqo1cbzeyT0ihiBciRJIpYAEgzK-cafPNfKpgjOkv3SeaFwAQPuFw13jiHf7nP4Gt2ukaw2g';
const ENV_VAPID_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const VAPID_PUBLIC_KEY = (!ENV_VAPID_KEY || ENV_VAPID_KEY === 'undefined' || ENV_VAPID_KEY === 'null')
    ? DEFAULT_VAPID_PUBLIC_KEY
    : ENV_VAPID_KEY;

function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding)
        .replace(/\-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

/**
 * Checks compatibility, registers the service worker, requests notification permission,
 * retrieves/creates the PushSubscription, and registers it with the backend API.
 */
export async function initWebPush(
    hospitalId: string,
    { promptUser = false }: { promptUser?: boolean } = {}
): Promise<void> {
    if (typeof window === 'undefined') return;

    // 1. Check browser compatibility (Safari on iPhone/iPad has no Notification API in a normal tab)
    if (!isPushSupported()) {
        throw new Error('Notifications are not supported in this browser. You will still see alerts inside the dashboard.');
    }

    // 2. Permission. Only a user tap may show the prompt (iOS requires a user gesture),
    // so ask first, before any other await uses up the tap.
    const current = getNotificationPermission();
    if (current !== 'granted' && !promptUser) {
        throw new Error(`Notification permission not granted: ${current}`);
    }
    const permission = current === 'granted' ? current : await requestNotificationPermission();
    if (permission !== 'granted') {
        throw new Error(`Notification permission denied: ${permission}`);
    }

    // 3. Register Service Worker sw.js
    const registration = await navigator.serviceWorker.register('/sw.js');
    console.log('[WebPush] Service Worker registered scope:', registration.scope);

    // Ensure the service worker is active and ready
    await navigator.serviceWorker.ready;
    console.log('[WebPush] Service Worker is active and ready.');

    // 4. Retrieve PushSubscription object using the public VAPID key
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
        console.log('[WebPush] No subscription found, creating new subscription...');
        subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
    }

    console.log('[WebPush] Subscription acquired:', subscription);

    // 5. Send that JSON subscription payload along with the logged-in Hospital's ID to backend
    const response = await api.post('/notifications/subscribe', {
        subscription,
        hospitalId
    });

    if (response.data && response.data.success) {
        console.log('[WebPush] Subscription saved successfully on backend.');
    } else {
        throw new Error(response.data?.message || 'Backend registration rejected.');
    }
}

