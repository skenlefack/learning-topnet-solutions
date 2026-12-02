// ============================================================================
// Topnet Solutions Academy — Email Service (Postmark)
// Transactional emails: welcome, password reset, notifications
// ============================================================================
import { ServerClient } from 'postmark';

const POSTMARK_TOKEN = process.env.POSTMARK_API_TOKEN || '';
const EMAIL_FROM = process.env.EMAIL_FROM || 'noreply@topnet-solutions.com';
const APP_URL = process.env.APP_URL || 'https://learning.topnet-solutions.com';

let client: ServerClient | null = null;

function getClient(): ServerClient | null {
  if (!POSTMARK_TOKEN) {
    console.warn('[email] POSTMARK_API_TOKEN not set — emails disabled');
    return null;
  }
  if (!client) {
    client = new ServerClient(POSTMARK_TOKEN);
  }
  return client;
}

// ---------------------------------------------------------------------------
// Topnet Solutions brand (same palette as frontend/tailwind.config.js)
// ---------------------------------------------------------------------------

const BRAND = {
  navy: '#1B0CB3',
  navyDeep: '#0D0670',
  navyLight: '#E8E6F8',
  green: '#00B341',
  greenPale: '#E8F8EE',
  gold: '#A09060',
  goldPale: '#F5F0E5',
  surface: '#F5F6FA',
  text: '#212529',
  body: '#3D4451',
  muted: '#6C757D',
  border: '#E3E5EE',
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

// ---------------------------------------------------------------------------
// Translations
// ---------------------------------------------------------------------------

type Lang = 'fr' | 'en' | 'pt' | 'ar';

const STRINGS = {
  fr: {
    hello: (n: string) => `Bonjour ${n},`,
    linkFallback: 'Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :',
    goToPlatform: 'Accéder à la plateforme',
    login: 'Se connecter',
    footerTagline: 'La plateforme de formation en ligne de Topnet Solutions',
    footerAuto: 'Cet email a été envoyé automatiquement, merci de ne pas y répondre.',
    footerRights: 'Tous droits réservés.',
    welcomeSubject: 'Bienvenue sur Topnet Solutions Academy',
    welcomePreheader: 'Votre compte est prêt : voici vos identifiants de connexion.',
    welcomeTitle: 'Bienvenue à bord !',
    welcomeSubtitle: 'Votre compte de formation est prêt',
    welcomeIntro: 'Votre compte a été créé sur Topnet Solutions Academy. Voici vos identifiants pour vous connecter :',
    emailLabel: 'Adresse e-mail',
    tempPasswordLabel: 'Mot de passe temporaire',
    nextSteps: 'Pour bien démarrer',
    step1: 'Connectez-vous avec les identifiants ci-dessus.',
    step2: 'Choisissez un mot de passe personnel dans votre profil.',
    step3: 'Explorez le catalogue et commencez votre premier cours.',
    welcomeCta: 'Me connecter',
    resetSubject: 'Réinitialisez votre mot de passe — Topnet Solutions Academy',
    resetPreheader: 'Choisissez un nouveau mot de passe en un clic. Le lien expire dans 1 heure.',
    resetTitle: 'Réinitialisation du mot de passe',
    resetSubtitle: 'Un nouveau départ en un clic',
    resetIntro: 'Nous avons reçu une demande de réinitialisation du mot de passe de votre compte. Cliquez sur le bouton ci-dessous pour en choisir un nouveau.',
    resetCta: 'Choisir un nouveau mot de passe',
    resetExpiry: 'Pour votre sécurité, ce lien est valable <strong>1 heure</strong> et ne peut être utilisé qu’une seule fois.',
    resetIgnore: 'Vous n’êtes pas à l’origine de cette demande ? Ignorez simplement cet email : votre mot de passe actuel reste inchangé.',
    changedSubject: 'Mot de passe modifié — Topnet Solutions Academy',
    changedPreheader: 'Le mot de passe de votre compte vient d’être modifié.',
    changedTitle: 'Mot de passe modifié',
    changedSubtitle: 'Votre compte est sécurisé',
    changedIntro: 'Le mot de passe de votre compte Topnet Solutions Academy a été modifié avec succès.',
    changedWhen: 'Date de la modification',
    changedNotYou: 'Vous n’êtes pas à l’origine de cette modification ? Réinitialisez immédiatement votre mot de passe et contactez votre administrateur.',
    notificationPreheader: 'Nouvelle notification de Topnet Solutions Academy',
  },
  en: {
    hello: (n: string) => `Hello ${n},`,
    linkFallback: 'If the button does not work, copy this link into your browser:',
    goToPlatform: 'Go to the platform',
    login: 'Log in',
    footerTagline: 'The online learning platform of Topnet Solutions',
    footerAuto: 'This email was sent automatically, please do not reply.',
    footerRights: 'All rights reserved.',
    welcomeSubject: 'Welcome to Topnet Solutions Academy',
    welcomePreheader: 'Your account is ready: here are your login details.',
    welcomeTitle: 'Welcome aboard!',
    welcomeSubtitle: 'Your learning account is ready',
    welcomeIntro: 'Your account has been created on Topnet Solutions Academy. Here are your login details:',
    emailLabel: 'Email address',
    tempPasswordLabel: 'Temporary password',
    nextSteps: 'Getting started',
    step1: 'Log in with the credentials above.',
    step2: 'Choose your own password in your profile.',
    step3: 'Browse the catalogue and start your first course.',
    welcomeCta: 'Log me in',
    resetSubject: 'Reset your password — Topnet Solutions Academy',
    resetPreheader: 'Choose a new password in one click. The link expires in 1 hour.',
    resetTitle: 'Password reset',
    resetSubtitle: 'A fresh start in one click',
    resetIntro: 'We received a request to reset the password of your account. Click the button below to choose a new one.',
    resetCta: 'Choose a new password',
    resetExpiry: 'For your security, this link is valid for <strong>1 hour</strong> and can only be used once.',
    resetIgnore: 'Did not request this? Simply ignore this email: your current password stays unchanged.',
    changedSubject: 'Password changed — Topnet Solutions Academy',
    changedPreheader: 'The password of your account has just been changed.',
    changedTitle: 'Password changed',
    changedSubtitle: 'Your account is secure',
    changedIntro: 'The password of your Topnet Solutions Academy account was changed successfully.',
    changedWhen: 'Changed on',
    changedNotYou: 'Did not make this change? Reset your password immediately and contact your administrator.',
    notificationPreheader: 'New notification from Topnet Solutions Academy',
  },
  pt: {
    hello: (n: string) => `Olá ${n},`,
    linkFallback: 'Se o botão não funcionar, copie este link no seu navegador:',
    goToPlatform: 'Aceder à plataforma',
    login: 'Iniciar sessão',
    footerTagline: 'A plataforma de formação online da Topnet Solutions',
    footerAuto: 'Este email foi enviado automaticamente, por favor não responda.',
    footerRights: 'Todos os direitos reservados.',
    welcomeSubject: 'Bem-vindo à Topnet Solutions Academy',
    welcomePreheader: 'A sua conta está pronta: aqui estão os seus dados de acesso.',
    welcomeTitle: 'Bem-vindo a bordo!',
    welcomeSubtitle: 'A sua conta de formação está pronta',
    welcomeIntro: 'A sua conta foi criada na Topnet Solutions Academy. Aqui estão os seus dados de acesso:',
    emailLabel: 'Endereço de email',
    tempPasswordLabel: 'Palavra-passe temporária',
    nextSteps: 'Para começar',
    step1: 'Inicie sessão com os dados acima.',
    step2: 'Escolha uma palavra-passe pessoal no seu perfil.',
    step3: 'Explore o catálogo e comece o seu primeiro curso.',
    welcomeCta: 'Iniciar sessão',
    resetSubject: 'Redefina a sua palavra-passe — Topnet Solutions Academy',
    resetPreheader: 'Escolha uma nova palavra-passe num clique. O link expira em 1 hora.',
    resetTitle: 'Redefinição da palavra-passe',
    resetSubtitle: 'Um novo começo num clique',
    resetIntro: 'Recebemos um pedido para redefinir a palavra-passe da sua conta. Clique no botão abaixo para escolher uma nova.',
    resetCta: 'Escolher uma nova palavra-passe',
    resetExpiry: 'Para sua segurança, este link é válido durante <strong>1 hora</strong> e só pode ser utilizado uma vez.',
    resetIgnore: 'Não fez este pedido? Basta ignorar este email: a sua palavra-passe atual permanece inalterada.',
    changedSubject: 'Palavra-passe alterada — Topnet Solutions Academy',
    changedPreheader: 'A palavra-passe da sua conta acabou de ser alterada.',
    changedTitle: 'Palavra-passe alterada',
    changedSubtitle: 'A sua conta está segura',
    changedIntro: 'A palavra-passe da sua conta Topnet Solutions Academy foi alterada com sucesso.',
    changedWhen: 'Data da alteração',
    changedNotYou: 'Não fez esta alteração? Redefina imediatamente a sua palavra-passe e contacte o seu administrador.',
    notificationPreheader: 'Nova notificação da Topnet Solutions Academy',
  },
  ar: {
    hello: (n: string) => `مرحبًا ${n}،`,
    linkFallback: 'إذا لم يعمل الزر، انسخ هذا الرابط في متصفحك:',
    goToPlatform: 'الانتقال إلى المنصة',
    login: 'تسجيل الدخول',
    footerTagline: 'منصة التدريب عبر الإنترنت من Topnet Solutions',
    footerAuto: 'تم إرسال هذا البريد تلقائيًا، يرجى عدم الرد عليه.',
    footerRights: 'جميع الحقوق محفوظة.',
    welcomeSubject: 'مرحبًا بك في Topnet Solutions Academy',
    welcomePreheader: 'حسابك جاهز: إليك بيانات تسجيل الدخول.',
    welcomeTitle: 'مرحبًا بك!',
    welcomeSubtitle: 'حساب التدريب الخاص بك جاهز',
    welcomeIntro: 'تم إنشاء حسابك على Topnet Solutions Academy. إليك بيانات تسجيل الدخول:',
    emailLabel: 'البريد الإلكتروني',
    tempPasswordLabel: 'كلمة المرور المؤقتة',
    nextSteps: 'للبدء',
    step1: 'سجّل الدخول باستخدام البيانات أعلاه.',
    step2: 'اختر كلمة مرور شخصية من ملفك الشخصي.',
    step3: 'تصفّح الكتالوج وابدأ دورتك الأولى.',
    welcomeCta: 'تسجيل الدخول',
    resetSubject: 'إعادة تعيين كلمة المرور — Topnet Solutions Academy',
    resetPreheader: 'اختر كلمة مرور جديدة بنقرة واحدة. تنتهي صلاحية الرابط خلال ساعة.',
    resetTitle: 'إعادة تعيين كلمة المرور',
    resetSubtitle: 'بداية جديدة بنقرة واحدة',
    resetIntro: 'تلقّينا طلبًا لإعادة تعيين كلمة مرور حسابك. انقر على الزر أدناه لاختيار كلمة مرور جديدة.',
    resetCta: 'اختيار كلمة مرور جديدة',
    resetExpiry: 'حفاظًا على أمانك، هذا الرابط صالح لمدة <strong>ساعة واحدة</strong> ولا يمكن استخدامه إلا مرة واحدة.',
    resetIgnore: 'لم تطلب ذلك؟ تجاهل هذا البريد ببساطة: ستبقى كلمة مرورك الحالية دون تغيير.',
    changedSubject: 'تم تغيير كلمة المرور — Topnet Solutions Academy',
    changedPreheader: 'تم تغيير كلمة مرور حسابك للتو.',
    changedTitle: 'تم تغيير كلمة المرور',
    changedSubtitle: 'حسابك آمن',
    changedIntro: 'تم تغيير كلمة مرور حسابك على Topnet Solutions Academy بنجاح.',
    changedWhen: 'تاريخ التغيير',
    changedNotYou: 'لست من قام بهذا التغيير؟ أعد تعيين كلمة مرورك فورًا وتواصل مع المسؤول.',
    notificationPreheader: 'إشعار جديد من Topnet Solutions Academy',
  },
} satisfies Record<Lang, Record<string, unknown>>;

function resolveLang(lang?: string): Lang {
  return lang === 'en' || lang === 'pt' || lang === 'ar' ? lang : 'fr';
}

// ---------------------------------------------------------------------------
// HTML building blocks (table layout + inline styles for email clients)
// ---------------------------------------------------------------------------

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface Layout {
  lang: Lang;
  preheader: string;
  icon: string;
  title: string;
  subtitle?: string;
  content: string;
}

function wrapHtml({ lang, preheader, icon, title, subtitle, content }: Layout): string {
  const t = STRINGS[lang];
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const align = lang === 'ar' ? 'right' : 'left';
  const year = new Date().getFullYear();
  const host = APP_URL.replace(/^https?:\/\//, '');

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.surface};font-family:${FONT};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.surface}" style="background:${BRAND.surface}">
<tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid ${BRAND.border}">
  <tr>
    <td height="6" bgcolor="${BRAND.navy}" style="height:6px;line-height:6px;font-size:0;background:${BRAND.navy}" width="50%">&nbsp;</td>
    <td height="6" bgcolor="${BRAND.green}" style="height:6px;line-height:6px;font-size:0;background:${BRAND.green}" width="30%">&nbsp;</td>
    <td height="6" bgcolor="${BRAND.gold}" style="height:6px;line-height:6px;font-size:0;background:${BRAND.gold}" width="20%">&nbsp;</td>
  </tr>
  <tr><td colspan="3" align="center" style="padding:28px 32px 20px">
    <a href="${APP_URL}" style="text-decoration:none">
      <img src="${APP_URL}/logo-topnet.jpg" width="170" alt="Topnet Solutions" style="display:block;width:170px;max-width:60%;height:auto;border:0">
    </a>
    <div style="margin-top:6px;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${BRAND.gold};font-weight:600">Academy</div>
  </td></tr>
  <tr><td colspan="3" style="padding:0 24px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.navy}" style="background:${BRAND.navy};background-image:linear-gradient(135deg,${BRAND.navy} 0%,${BRAND.navyDeep} 100%);border-radius:14px">
      <tr><td align="center" style="padding:32px 24px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td align="center" width="60" height="60" bgcolor="#ffffff" style="width:60px;height:60px;border-radius:30px;background:#ffffff;font-size:28px;line-height:60px;text-align:center">${icon}</td>
        </tr></table>
        <h1 style="margin:18px 0 0;font-size:24px;line-height:1.3;font-weight:700;color:#ffffff">${escapeHtml(title)}</h1>
        ${subtitle ? `<p style="margin:8px 0 0;font-size:15px;line-height:1.5;color:${BRAND.navyLight}">${escapeHtml(subtitle)}</p>` : ''}
      </td></tr>
    </table>
  </td></tr>
  <tr><td colspan="3" style="padding:32px 40px 36px;text-align:${align};font-size:15px;line-height:1.65;color:${BRAND.body}">
    ${content}
  </td></tr>
  <tr><td colspan="3" bgcolor="${BRAND.navyDeep}" style="background:${BRAND.navyDeep};padding:28px 32px;text-align:center">
    <p style="margin:0;font-size:15px;font-weight:700;color:#ffffff">Topnet Solutions <span style="color:${BRAND.green}">Academy</span></p>
    <p style="margin:6px 0 0;font-size:12px;line-height:1.5;color:#B9B4EC">${t.footerTagline}</p>
    <p style="margin:14px 0 0;font-size:13px">
      <a href="${APP_URL}" style="color:#ffffff;text-decoration:none;font-weight:600">${host}</a>
    </p>
    <p style="margin:18px 0 0;padding-top:16px;border-top:1px solid rgba(255,255,255,0.15);font-size:11px;line-height:1.6;color:#8F89D6">
      ${t.footerAuto}<br>&copy; ${year} Topnet Solutions. ${t.footerRights}
    </p>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function paragraph(html: string, style = ''): string {
  return `<p style="margin:0 0 16px;${style}">${html}</p>`;
}

function btn(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:28px auto">
  <tr><td align="center" bgcolor="${BRAND.navy}" style="border-radius:10px;background:${BRAND.navy}">
    <a href="${href}" style="display:inline-block;padding:15px 34px;font-family:${FONT};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px">${escapeHtml(label)}</a>
  </td></tr>
</table>`;
}

/** Highlighted box. `tone` picks the accent colour. */
function callout(html: string, tone: 'info' | 'success' | 'warning'): string {
  const accent = tone === 'warning' ? BRAND.gold : tone === 'success' ? BRAND.green : BRAND.navy;
  const bg = tone === 'warning' ? BRAND.goldPale : tone === 'success' ? BRAND.greenPale : BRAND.navyLight;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px">
  <tr>
    <td width="4" bgcolor="${accent}" style="width:4px;background:${accent};border-radius:4px"></td>
    <td bgcolor="${bg}" style="background:${bg};padding:14px 18px;font-size:14px;line-height:1.6;color:${BRAND.text};border-radius:0 8px 8px 0">${html}</td>
  </tr>
</table>`;
}

function infoRows(rows: { label: string; value: string; mono?: boolean }[]): string {
  const cells = rows.map((r, i) => `<tr><td style="padding:14px 20px;${i ? `border-top:1px solid ${BRAND.border};` : ''}">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:${BRAND.muted}">${escapeHtml(r.label)}</div>
      <div style="margin-top:4px;font-size:16px;font-weight:700;color:${BRAND.text};${r.mono ? "font-family:'SFMono-Regular',Consolas,'Liberation Mono',monospace;letter-spacing:1px;" : ''}">${escapeHtml(r.value)}</div>
    </td></tr>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.surface}" style="margin:8px 0 24px;background:${BRAND.surface};border:1px solid ${BRAND.border};border-radius:12px">${cells}</table>`;
}

function steps(title: string, items: string[]): string {
  const rows = items.map((item, i) => `<tr>
      <td width="36" valign="top" style="padding:6px 0">
        <div style="width:26px;height:26px;border-radius:13px;background:${BRAND.green};color:#ffffff;font-size:13px;font-weight:700;line-height:26px;text-align:center">${i + 1}</div>
      </td>
      <td valign="top" style="padding:8px 0;font-size:14px;line-height:1.5;color:${BRAND.body}">${escapeHtml(item)}</td>
    </tr>`).join('');
  return `<p style="margin:8px 0 8px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:${BRAND.navy}">${escapeHtml(title)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`;
}

function linkFallback(lang: Lang, url: string): string {
  return `<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:${BRAND.muted}">${STRINGS[lang].linkFallback}<br>
  <a href="${url}" style="color:${BRAND.navy};word-break:break-all">${escapeHtml(url)}</a></p>`;
}

function textBody(lines: (string | false | undefined)[]): string {
  return lines
    .filter((l): l is string => typeof l === 'string')
    .map((l) => l.replace(/<[^>]+>/g, ''))
    .concat(['', '—', 'Topnet Solutions Academy', APP_URL])
    .join('\n');
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface EmailUser {
  email: string;
  firstName: string;
  lastName?: string;
  preferredLanguage?: string;
}

/**
 * Send a raw email via Postmark.
 */
export async function sendEmail(
  to: string,
  subject: string,
  htmlBody: string,
  textBody?: string,
): Promise<boolean> {
  const pm = getClient();
  if (!pm) return false;
  try {
    await pm.sendEmail({
      From: `Topnet Solutions Academy <${EMAIL_FROM}>`,
      To: to,
      Subject: subject,
      HtmlBody: htmlBody,
      TextBody: textBody || subject,
      MessageStream: 'outbound',
    });
    console.log(`[email] Sent to ${to}: ${subject}`);
    return true;
  } catch (err: any) {
    console.error(`[email] Failed to send to ${to}: ${err.message}`);
    return false;
  }
}

export function renderWelcomeEmail(user: EmailUser, tempPassword: string) {
  const lang = resolveLang(user.preferredLanguage);
  const t = STRINGS[lang];
  const name = escapeHtml(user.firstName);
  const loginUrl = `${APP_URL}/login`;

  const html = wrapHtml({
    lang,
    preheader: t.welcomePreheader,
    icon: '&#127891;',
    title: t.welcomeTitle,
    subtitle: t.welcomeSubtitle,
    content: `
      ${paragraph(t.hello(`<strong style="color:${BRAND.text}">${name}</strong>`))}
      ${paragraph(t.welcomeIntro)}
      ${infoRows([
        { label: t.emailLabel, value: user.email },
        { label: t.tempPasswordLabel, value: tempPassword, mono: true },
      ])}
      ${steps(t.nextSteps, [t.step1, t.step2, t.step3])}
      ${btn(loginUrl, t.welcomeCta)}
      ${linkFallback(lang, loginUrl)}`,
  });

  const text = textBody([
    t.hello(user.firstName), '', t.welcomeIntro, '',
    `${t.emailLabel}: ${user.email}`, `${t.tempPasswordLabel}: ${tempPassword}`, '',
    `${t.nextSteps}:`, `1. ${t.step1}`, `2. ${t.step2}`, `3. ${t.step3}`, '',
    `${t.welcomeCta}: ${loginUrl}`,
  ]);

  return { subject: t.welcomeSubject, html, text };
}

export function renderPasswordResetEmail(user: EmailUser, resetToken: string) {
  const lang = resolveLang(user.preferredLanguage);
  const t = STRINGS[lang];
  const resetUrl = `${APP_URL}/login?reset=${encodeURIComponent(resetToken)}`;

  const html = wrapHtml({
    lang,
    preheader: t.resetPreheader,
    icon: '&#128273;',
    title: t.resetTitle,
    subtitle: t.resetSubtitle,
    content: `
      ${paragraph(t.hello(`<strong style="color:${BRAND.text}">${escapeHtml(user.firstName)}</strong>`))}
      ${paragraph(t.resetIntro)}
      ${btn(resetUrl, t.resetCta)}
      ${callout(`&#9201;&nbsp; ${t.resetExpiry}`, 'info')}
      ${paragraph(t.resetIgnore, `font-size:13px;color:${BRAND.muted}`)}
      ${linkFallback(lang, resetUrl)}`,
  });

  const text = textBody([
    t.hello(user.firstName), '', t.resetIntro, '', `${t.resetCta}: ${resetUrl}`, '', t.resetExpiry, t.resetIgnore,
  ]);

  return { subject: t.resetSubject, html, text };
}

export function renderPasswordChangedEmail(user: EmailUser, changedAt = new Date()) {
  const lang = resolveLang(user.preferredLanguage);
  const t = STRINGS[lang];
  const loginUrl = `${APP_URL}/login`;
  const when = `${new Intl.DateTimeFormat(lang, {
    dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC',
  }).format(changedAt)} UTC`;

  const html = wrapHtml({
    lang,
    preheader: t.changedPreheader,
    icon: '&#128274;',
    title: t.changedTitle,
    subtitle: t.changedSubtitle,
    content: `
      ${paragraph(t.hello(`<strong style="color:${BRAND.text}">${escapeHtml(user.firstName)}</strong>`))}
      ${callout(`&#10004;&nbsp; ${t.changedIntro}`, 'success')}
      ${infoRows([
        { label: t.emailLabel, value: user.email },
        { label: t.changedWhen, value: when },
      ])}
      ${callout(`&#9888;&nbsp; ${t.changedNotYou}`, 'warning')}
      ${btn(loginUrl, t.login)}`,
  });

  const text = textBody([
    t.hello(user.firstName), '', t.changedIntro, `${t.changedWhen}: ${when}`, '', t.changedNotYou, '', `${t.login}: ${loginUrl}`,
  ]);

  return { subject: t.changedSubject, html, text };
}

export function renderNotificationEmail(
  user: EmailUser,
  title: string,
  body: string,
  ctaUrl?: string,
  ctaLabel?: string,
) {
  const lang = resolveLang(user.preferredLanguage);
  const t = STRINGS[lang];
  const url = ctaUrl || APP_URL;
  const label = ctaLabel || t.goToPlatform;

  const html = wrapHtml({
    lang,
    preheader: title || t.notificationPreheader,
    icon: '&#128276;',
    title,
    content: `
      ${paragraph(t.hello(`<strong style="color:${BRAND.text}">${escapeHtml(user.firstName)}</strong>`))}
      ${paragraph(escapeHtml(body).replace(/\n/g, '<br>'))}
      ${btn(url, label)}`,
  });

  const text = textBody([t.hello(user.firstName), '', body, '', `${label}: ${url}`]);

  return { subject: title, html, text };
}

/**
 * Welcome email with temporary password.
 */
export async function sendWelcomeEmail(
  user: EmailUser,
  tempPassword: string,
): Promise<boolean> {
  const { subject, html, text } = renderWelcomeEmail(user, tempPassword);
  return sendEmail(user.email, subject, html, text);
}

/**
 * Password reset email with token link.
 */
export async function sendPasswordResetEmail(
  user: EmailUser,
  resetToken: string,
): Promise<boolean> {
  const { subject, html, text } = renderPasswordResetEmail(user, resetToken);
  return sendEmail(user.email, subject, html, text);
}

/**
 * Password changed confirmation email.
 */
export async function sendPasswordChangedEmail(
  user: EmailUser,
): Promise<boolean> {
  const { subject, html, text } = renderPasswordChangedEmail(user);
  return sendEmail(user.email, subject, html, text);
}

/**
 * Generic notification email (enrollment, certification, completion, etc.)
 */
export async function sendNotificationEmail(
  user: EmailUser,
  title: string,
  body: string,
  ctaUrl?: string,
  ctaLabel?: string,
): Promise<boolean> {
  const { subject, html, text } = renderNotificationEmail(user, title, body, ctaUrl, ctaLabel);
  return sendEmail(user.email, subject, html, text);
}
