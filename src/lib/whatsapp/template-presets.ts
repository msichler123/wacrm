import type { MessageTemplate, TemplateButton } from '@/types'

/**
 * Ready-made message templates offered in the "New template" dialog.
 * Wording comes from the `Settings.templates.presets` catalogue so the
 * template is written in the language the user works in; the user can
 * still edit everything before submitting it to Meta.
 */
export type TemplatePresetSlug = 'callback' | 'review_request'

export const TEMPLATE_PRESET_SLUGS: TemplatePresetSlug[] = ['callback', 'review_request']

export interface TemplatePresetFill {
  name: string
  category: MessageTemplate['category']
  language: string
  body_text: string
  body_samples: string[]
  footer_text: string
  buttons: TemplateButton[]
}

type Translate = (key: string) => string

/** UI locale → Meta template language code. */
const META_LANGUAGE: Record<string, string> = {
  de: 'de',
  en: 'en_US',
  es: 'es',
  pt: 'pt_BR',
  ko: 'ko',
}

export function metaLanguageForLocale(locale: string): string {
  return META_LANGUAGE[locale] ?? 'en_US'
}

export function buildTemplatePreset(
  slug: TemplatePresetSlug,
  t: Translate,
  locale: string,
): TemplatePresetFill {
  const language = metaLanguageForLocale(locale)
  switch (slug) {
    case 'callback':
      // Answers a customer who wrote while you were closed, after the 24h
      // window lapsed. Quick-reply buttons reopen the window with one tap.
      return {
        name: t('callback.name'),
        category: 'Utility',
        language,
        body_text: t('callback.body'),
        body_samples: [t('callback.sample')],
        footer_text: '',
        buttons: [
          { type: 'QUICK_REPLY', text: t('callback.buttonChat') },
          { type: 'QUICK_REPLY', text: t('callback.buttonCall') },
        ],
      }
    case 'review_request':
      // Meta treats review requests as marketing. The URL is left blank on
      // purpose: the user must paste their own Google review link.
      return {
        name: t('review_request.name'),
        category: 'Marketing',
        language,
        body_text: t('review_request.body'),
        body_samples: [],
        footer_text: '',
        buttons: [{ type: 'URL', text: t('review_request.button'), url: '' }],
      }
  }
}
