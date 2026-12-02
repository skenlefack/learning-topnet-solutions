// ============================================================================
// Topnet Solutions Academy — Unit Tests: Email templates
// ============================================================================
import { describe, it, expect } from 'vitest';
import {
  escapeHtml,
  renderWelcomeEmail,
  renderPasswordResetEmail,
  renderPasswordChangedEmail,
  renderNotificationEmail,
} from '../../../packages/shared/src/utils/email';

const user = { email: 'ada@example.com', firstName: 'Ada', preferredLanguage: 'fr' };

describe('email templates', () => {
  it('escapes HTML', () => {
    expect(escapeHtml(`<b>"x" & 'y'</b>`)).toBe('&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;');
  });

  it('renders the welcome email with credentials and brand logo', () => {
    const { subject, html, text } = renderWelcomeEmail(user, 'Tmp#123');
    expect(subject).toBe('Bienvenue sur Topnet Solutions Academy');
    expect(html).toContain('/logo-topnet.jpg');
    expect(html).toContain('#1B0CB3');
    expect(html).toContain('Tmp#123');
    expect(text).toContain('Mot de passe temporaire: Tmp#123');
    expect(text).not.toMatch(/<[a-z]/);
  });

  it('puts the encoded token in the reset link', () => {
    const { html, text } = renderPasswordResetEmail({ ...user, preferredLanguage: 'en' }, 'abc123');
    expect(html).toContain('/login?reset=abc123');
    expect(html).toContain('lang="en"');
    expect(text).toContain('Choose a new password: ');
  });

  it('renders Arabic right-to-left', () => {
    const { html } = renderPasswordChangedEmail({ ...user, preferredLanguage: 'ar' }, new Date('2026-12-02T10:00:00Z'));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('UTC');
  });

  it('falls back to French for unknown languages', () => {
    expect(renderPasswordResetEmail({ ...user, preferredLanguage: 'de' }, 't').subject).toContain('Réinitialisez');
  });

  it('escapes user-provided content in notifications', () => {
    const { html } = renderNotificationEmail(
      { ...user, firstName: '<script>x</script>' },
      'Cours <b>terminé</b>',
      'Ligne 1\nLigne 2 <img src=x>',
    );
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x>');
    expect(html).toContain('Ligne 1<br>Ligne 2');
    expect(html).toContain('Cours &lt;b&gt;terminé&lt;/b&gt;');
  });
});
