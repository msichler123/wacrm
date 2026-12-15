'use client';

import { useEffect, useState } from 'react';
import { CheckCheck, Loader2 } from 'lucide-react';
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

/**
 * Account-wide switch for blue ticks. Stays disabled until WhatsApp is
 * connected and migration 071 is applied; only admins can change it.
 */
export function ReadReceiptsCard({ className }: { className?: string }) {
  const t = useTranslations('ReadReceipts');
  const { accountId, canEditSettings } = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    createClient()
      .from('whatsapp_config')
      .select('send_read_receipts')
      .eq('account_id', accountId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.error('Failed to load the read receipt setting:', error);
          return;
        }
        if (data) setEnabled(data.send_read_receipts !== false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  const onToggle = async (next: boolean) => {
    if (!accountId) return;
    setSaving(true);
    const { data, error } = await createClient()
      .from('whatsapp_config')
      .update({ send_read_receipts: next })
      .eq('account_id', accountId)
      .select('send_read_receipts')
      .maybeSingle();
    setSaving(false);
    if (error || !data) {
      console.error('Failed to save the read receipt setting:', error);
      toast.error(t('saveFailed'));
      return;
    }
    setEnabled(data.send_read_receipts !== false);
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-foreground">
          <CheckCheck className="size-4 text-muted-foreground" />
          {t('title')}
        </CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
          <p className="text-sm font-medium text-foreground">
            {t('toggleLabel')}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {saving && (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            )}
            <Switch
              checked={enabled === true}
              onCheckedChange={(next) => void onToggle(next)}
              disabled={saving || enabled === null || !canEditSettings}
              aria-label={t('toggleLabel')}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
