import { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { supabase } from '@/lib/supabase';

/** A photo from a private bucket (check-in, dispute, receipt) through a 1-hour signed link. */
export function PrivatePhoto({ bucket, path, label }: { bucket: string; path: string; label: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    supabase.storage.from(bucket).createSignedUrl(path, 3600).then(({ data }) => setUri(data?.signedUrl ?? null));
  }, [bucket, path]);
  return uri ? <Image source={{ uri }} style={{ width: '100%', height: 220, borderRadius: 16, marginTop: 8 }} accessibilityLabel={label} /> : null;
}
