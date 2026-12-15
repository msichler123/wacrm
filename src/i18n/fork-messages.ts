// ============================================================
// Texts for features that exist only in this fork.
//
// They live here rather than in `messages/*.json` so that pulling
// upstream changes never conflicts in those files. Each top-level key
// is its own namespace: `useTranslations('MessageSignature')`.
// `satisfies` makes a missing translation a type error.
// ============================================================

const en = {
  MessageSignature: {
    title: 'Message signature',
    description:
      'Ends your inbox replies with your first name, so customers know who wrote to them. Applies to your account only.',
    toggleLabel: 'Sign my replies',
    nameMissing: 'Enter your name above first.',
    enabledToast: 'Your replies will now be signed',
    disabledToast: 'Your replies are no longer signed',
    saveFailed: "Couldn't save the signature setting",
    tooLong:
      'The message and your signature together exceed {max} characters',
  },
};

type ForkMessages = typeof en;

const FORK_MESSAGES = {
  en,
  de: {
    MessageSignature: {
      title: 'Signatur',
      description:
        'Beendet deine Antworten im Posteingang mit deinem Vornamen, damit Kunden wissen, wer ihnen schreibt. Gilt nur für dein Konto.',
      toggleLabel: 'Meine Antworten unterschreiben',
      nameMissing: 'Trage oben zuerst deinen Namen ein.',
      enabledToast: 'Deine Antworten werden jetzt unterschrieben',
      disabledToast: 'Deine Antworten werden nicht mehr unterschrieben',
      saveFailed: 'Die Signatur-Einstellung konnte nicht gespeichert werden',
      tooLong: 'Nachricht und Signatur sind zusammen länger als {max} Zeichen',
    },
  },
  es: {
    MessageSignature: {
      title: 'Firma de mensajes',
      description:
        'Termina tus respuestas de la bandeja de entrada con tu nombre, para que los clientes sepan quién les escribe. Solo se aplica a tu cuenta.',
      toggleLabel: 'Firmar mis respuestas',
      nameMissing: 'Primero escribe tu nombre arriba.',
      enabledToast: 'Tus respuestas ahora llevarán firma',
      disabledToast: 'Tus respuestas ya no llevan firma',
      saveFailed: 'No se pudo guardar la configuración de la firma',
      tooLong: 'El mensaje y tu firma superan juntos los {max} caracteres',
    },
  },
  pt: {
    MessageSignature: {
      title: 'Assinatura de mensagens',
      description:
        'Termina suas respostas na caixa de entrada com seu primeiro nome, para que os clientes saibam quem escreveu. Vale apenas para a sua conta.',
      toggleLabel: 'Assinar minhas respostas',
      nameMissing: 'Primeiro informe seu nome acima.',
      enabledToast: 'Suas respostas agora serão assinadas',
      disabledToast: 'Suas respostas não são mais assinadas',
      saveFailed: 'Não foi possível salvar a configuração da assinatura',
      tooLong:
        'A mensagem e a sua assinatura juntas passam de {max} caracteres',
    },
  },
  ko: {
    MessageSignature: {
      title: '메시지 서명',
      description:
        '받은편지함 답장 끝에 내 이름을 붙여 고객이 누가 답했는지 알 수 있게 합니다. 내 계정에만 적용됩니다.',
      toggleLabel: '내 답장에 서명 추가',
      nameMissing: '먼저 위에 이름을 입력하세요.',
      enabledToast: '이제 답장에 서명이 추가됩니다',
      disabledToast: '더 이상 답장에 서명이 추가되지 않습니다',
      saveFailed: '서명 설정을 저장하지 못했습니다',
      tooLong: '메시지와 서명을 합쳐 {max}자를 초과했습니다',
    },
  },
} satisfies Record<string, ForkMessages>;

/** This fork's texts for `locale`, English when it is unknown. */
export function forkMessages(locale: string): ForkMessages {
  return Object.hasOwn(FORK_MESSAGES, locale)
    ? FORK_MESSAGES[locale as keyof typeof FORK_MESSAGES]
    : en;
}
