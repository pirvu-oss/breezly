import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  captureAmount, feeFor, holdAmount, MAX_LEAD_MS, validateReceipt, validateTask,
} from "./money.ts";

const now = new Date("2026-12-11T12:00:00Z");
const base = { laborBani: 3000, budgetBani: 0, categoryRequiresReceipt: false, scheduledAt: now, now };

Deno.test("fee is 8% of labour, rounded", () => {
  assertEquals(feeFor(3000), 240);
  assertEquals(feeFor(2050), 164);
  assertEquals(feeFor(2006), 160); // 160.48 -> 160
  assertEquals(feeFor(2007), 161); // 160.56 -> 161
});
Deno.test("hold = labour + fee + budget", () => assertEquals(holdAmount({ laborBani: 3000, budgetBani: 20000 }), 23240));
Deno.test("capture uses receipt, fee never on receipt", () => assertEquals(captureAmount({ laborBani: 3000, receiptBani: 18750 }), 21990));
Deno.test("valid task passes", () => assertEquals(validateTask(base), null));
Deno.test("valid shopping task passes", () => assertEquals(validateTask({ ...base, budgetBani: 30000, categoryRequiresReceipt: true }), null));
Deno.test("labour under 20 lei rejected", () => assert(validateTask({ ...base, laborBani: 1999 }) !== null));
Deno.test("budget over 300 lei rejected", () => assert(validateTask({ ...base, budgetBani: 30001, categoryRequiresReceipt: true }) !== null));
Deno.test("budget on non-shopping category rejected", () => assert(validateTask({ ...base, budgetBani: 100 }) !== null));
Deno.test("more than 5 days ahead rejected", () => assert(validateTask({ ...base, scheduledAt: new Date(now.getTime() + MAX_LEAD_MS + 60000) }) !== null));
Deno.test("in the past rejected", () => assert(validateTask({ ...base, scheduledAt: new Date(now.getTime() - 60000) }) !== null));
Deno.test("receipt over budget rejected", () => assert(validateReceipt(20001, 20000) !== null));
Deno.test("receipt within budget ok", () => assertEquals(validateReceipt(20000, 20000), null));
Deno.test("non-integer amounts rejected", () => {
  assert(validateTask({ ...base, laborBani: 3000.5 }) !== null);
  assert(validateTask({ ...base, budgetBani: 10.5, categoryRequiresReceipt: true }) !== null);
  assert(validateReceipt(100.5, 20000) !== null);
  assert(validateReceipt(-1, 20000) !== null);
});
