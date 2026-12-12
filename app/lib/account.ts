import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { TERMS_VERSION } from '@/lib/legal';
import { supabase } from '@/lib/supabase';

export type AccountGate = { consented: boolean; deleting: boolean; bannedReason: string | null };

const listeners = new Set<() => void>();
/** Call after the user accepts the Terms so the root layout lets them in. */
export const refreshAccountGate = () => listeners.forEach((f) => f());

/** undefined while loading or signed out. */
export function useAccountGate(session: Session | null | undefined): AccountGate | undefined {
  const [gate, setGate] = useState<AccountGate>();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const f = () => setTick((t) => t + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  useEffect(() => {
    setGate(undefined);
    if (!session) return;
    Promise.all([
      supabase.from('consents').select('kind').eq('version', TERMS_VERSION),
      supabase.from('profiles').select('deletion_requested_at,banned_at,banned_reason').single(),
    ]).then(([c, p]) => {
      const kinds = new Set((c.data ?? []).map((r) => r.kind));
      setGate({
        consented: kinds.has('terms') && kinds.has('unusual_clauses'), deleting: !!p.data?.deletion_requested_at,
        bannedReason: p.data?.banned_at ? p.data.banned_reason ?? '' : null,
      });
    });
  }, [session?.user.id, tick]);
  return gate;
}
