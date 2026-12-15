'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import { buildReplySignature } from '@/lib/inbox/reply-signature';

/**
 * The signed-in user's reply-signature switch (migration 070), stored on
 * their profile so it follows them across devices. Read separately from
 * `useAuth` so a missing column only disables the signature.
 */
export function useReplySignature() {
  const { user, profile } = useAuth();
  const userId = user?.id;
  const [enabled, setEnabled] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    createClient()
      .from('profiles')
      .select('reply_signature_enabled')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) console.error('Failed to load reply signature:', error);
        setEnabled(data?.reply_signature_enabled === true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  /** Flip and persist the switch. Returns false when saving failed. */
  const toggle = useCallback(async (): Promise<boolean> => {
    if (!userId) return false;
    const next = !enabled;
    setSaving(true);
    const { error } = await createClient()
      .from('profiles')
      .update({ reply_signature_enabled: next })
      .eq('user_id', userId);
    setSaving(false);
    if (error) {
      console.error('Failed to save reply signature:', error);
      return false;
    }
    setEnabled(next);
    return true;
  }, [userId, enabled]);

  return {
    enabled,
    saving,
    toggle,
    signature: buildReplySignature(profile?.full_name),
  };
}
