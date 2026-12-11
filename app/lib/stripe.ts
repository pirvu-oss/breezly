import { initPaymentSheet, initStripe, presentPaymentSheet } from '@stripe/stripe-react-native';
import { callFn } from '@/lib/supabase';

let ready: Promise<void> | null = null;
export function ensureStripe() {
  ready ??= initStripe({
    publishableKey: process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY!,
    merchantIdentifier: 'merchant.ro.beezly',
    urlScheme: 'beezly',
  });
  return ready;
}

/** Saves a card / Apple Pay / Google Pay (PayPal where Stripe offers it). Returns false if the user closed the sheet. */
export async function saveCard(): Promise<boolean> {
  await ensureStripe();
  const p = await callFn<{ setupIntentClientSecret: string; ephemeralKey: string; customerId: string }>('setup-card');
  const init = await initPaymentSheet({
    merchantDisplayName: 'Beezly',
    customerId: p.customerId,
    customerEphemeralKeySecret: p.ephemeralKey,
    setupIntentClientSecret: p.setupIntentClientSecret,
    returnURL: 'beezly://stripe-redirect',
    applePay: { merchantCountryCode: 'RO' },
    googlePay: { merchantCountryCode: 'RO', testEnv: true },
  });
  if (init.error) throw new Error('Nu am putut deschide plata: ' + init.error.message);
  const res = await presentPaymentSheet();
  if (res.error?.code === 'Canceled') return false;
  if (res.error) throw new Error(res.error.message);
  return true;
}
