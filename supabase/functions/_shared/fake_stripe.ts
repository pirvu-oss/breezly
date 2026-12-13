// Records calls; each method can be overridden per test.
import type { Stripe } from "./stripe.ts";

export type Call = { method: string; args: unknown[] };

export function fakeStripe(over: Record<string, (...a: any[]) => unknown> = {}) {
  const calls: Call[] = [];
  let n = 0;
  const rec = (method: string, dflt: (...a: any[]) => unknown) => (...args: unknown[]) => {
    calls.push({ method, args });
    return Promise.resolve().then(() => (over[method] ?? dflt)(...args));
  };
  const stripe = {
    accounts: {
      create: rec("accounts.create", () => ({ id: `acct_${++n}` })),
      retrieve: rec("accounts.retrieve", (id: string) => ({ id, settings: { payouts: { schedule: { interval: "daily" } } } })),
      update: rec("accounts.update", (id: string) => ({ id })),
    },
    balance: { retrieve: rec("balance.retrieve", () => ({ available: [], pending: [] })) },
    payouts: {
      create: rec("payouts.create", (p: { amount: number }) => ({ id: `po_${++n}`, amount: p.amount, arrival_date: 1765000000 })),
      list: rec("payouts.list", () => ({ data: [] })),
    },
    accountLinks: { create: rec("accountLinks.create", () => ({ url: "https://connect.stripe.com/setup/x" })) },
    customers: { create: rec("customers.create", () => ({ id: `cus_${++n}` })) },
    ephemeralKeys: { create: rec("ephemeralKeys.create", () => ({ secret: "ek_test" })) },
    setupIntents: { create: rec("setupIntents.create", () => ({ id: `seti_${++n}`, client_secret: "seti_secret" })) },
    paymentIntents: {
      create: rec("paymentIntents.create", () => ({ id: `pi_${++n}`, status: "requires_capture", client_secret: "pi_secret" })),
      retrieve: rec("paymentIntents.retrieve", (id: string) => ({ id, status: "requires_action", client_secret: "pi_secret" })),
      capture: rec("paymentIntents.capture", (id: string, p: { amount_to_capture: number }) =>
        ({ id, status: "succeeded", amount_received: p.amount_to_capture, latest_charge: "ch_1" })),
      cancel: rec("paymentIntents.cancel", (id: string) => ({ id, status: "canceled" })),
      confirm: rec("paymentIntents.confirm", (id: string) => ({ id, status: "requires_action", client_secret: "pi_secret" })),
    },
    transfers: {
      create: rec("transfers.create", (p: { amount: number }) => ({ id: `tr_${++n}`, amount: p.amount })),
      list: rec("transfers.list", () => ({ data: [] })),
    },
    refunds: {
      create: rec("refunds.create", (p: { amount: number }) => ({ id: `re_${++n}`, amount: p.amount, status: "succeeded" })),
      list: rec("refunds.list", () => ({ data: [] })),
    },
  };
  return { stripe: stripe as unknown as Stripe, calls, count: (m: string) => calls.filter((c) => c.method === m).length };
}
