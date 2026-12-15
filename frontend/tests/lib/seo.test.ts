import { describe, it, expect } from 'vitest';
import { describe as describeText, jsonLd, courseLd, absolute, SITE_URL } from '@/lib/seo';

describe('seo helpers', () => {
  it('cuts a meta description on a word, without HTML', () => {
    const long = '<p>Apprenez Excel pas à pas</p> '.repeat(12);
    const d = describeText(long);
    expect(d.length).toBeLessThanOrEqual(160);
    expect(d).not.toContain('<');
    expect(d.endsWith('…')).toBe(true);
  });

  it('makes relative addresses absolute', () => {
    expect(absolute('/storage/a.jpg')).toBe(`${SITE_URL}/storage/a.jpg`);
    expect(absolute('https://cdn.example/a.jpg')).toBe('https://cdn.example/a.jpg');
    expect(absolute(null)).toBeUndefined();
  });

  it('describes a free and a paid course for search engines', () => {
    const base = { slug: 'excel', title: { fr: 'Excel' }, description: { fr: 'Tableaux' }, level: 'beginner', estimated_hours: 6 };
    expect(courseLd({ ...base, is_paid: false }).offers).toMatchObject({ price: 0, category: 'Free' });
    expect(courseLd({ ...base, is_paid: true, price: 7500, currency: 'XAF' }).offers).toMatchObject({ price: 7500, priceCurrency: 'XAF' });
    expect(courseLd(base).hasCourseInstance).toMatchObject({ courseMode: 'Online', courseWorkload: 'PT6H' });
  });

  it('cannot close its script tag', () => {
    expect(jsonLd({ name: '</script><script>alert(1)</script>' })).not.toContain('</script>');
  });
});
