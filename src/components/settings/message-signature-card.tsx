'use client';

import { useEffect, useState } from 'react';
import { Loader2, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/use-auth';
import { createClient } from '@/lib/supabase/client';
import { buildSignature } from '@/lib/whatsapp/signature';

/**
 * Per-user switch for the signature under inbox replies. Loads its own
 * column rather than widening the shared profile query, so a database
 * without migration 070 only disables this card, not the whole app.
 */
export function MessageSignatureCard({ className }: { className?: string }) {
  const t = useTranslations('MessageSignature');
  const { user, profile } = useAuth();
  const userId = user?.id;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    createClient()
      .from('profiles')
      .select('message_signature_enabled')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          console.error('Failed to load the signature setting:', error);
          return;
        }
        setEnabled(data.message_signature_enabled === true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const signature = buildSignature(profile?.full_name);

  const onToggle = async (next: boolean) => {
    if (!userId) return;
    setSaving(true);
    const { data, error } = await createClient()
      .from('profiles')
      .update({ message_signature_enabled: next })
      .eq('user_id', userId)
      .select('message_signature_enabled')
      .maybeSingle();
    setSaving(false);
    if (error || !data) {
      console.error('Failed to save the signature setting:', error);
      toast.error(t('saveFailed'));
      return;
    }
    setEnabled(data.message_signature_enabled === true);
    toast.success(next ? t('enabledToast') : t('disabledToast'));
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-foreground">
          <PenLine className="size-4 text-muted-foreground" />
          {t('title')}
        </CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              {t('toggleLabel')}
            </p>
            <p className="text-xs text-muted-foreground">
              {signature ?? t('nameMissing')}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {saving && (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            )}
            <Switch
              checked={enabled === true}
              onCheckedChange={(next) => void onToggle(next)}
              disabled={saving || enabled === null || (!signature && !enabled)}
              aria-label={t('toggleLabel')}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
