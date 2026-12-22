// ============================================================================
// Topnet Solutions Academy — Unit Tests: tutor lesson chunker
// ============================================================================
import { describe, it, expect } from 'vitest';
import {
  chunkLesson,
  htmlToBlocks,
  chunkBlocks,
  embedText,
  decodeEntities,
  MAX_CHARS,
} from '../../../packages/academy-tutor/src/services/chunker';

const para = (n: number, size = 300) => `<p>${`Phrase ${n} `.repeat(Math.ceil(size / 10)).slice(0, size)}.</p>`;

describe('htmlToBlocks', () => {
  it('reads headings, bold-only paragraphs, lists, tables and code', () => {
    const html = [
      '<h3>Les variables</h3>',
      '<p><strong>Déclarer une variable :</strong></p>',
      '<p>On utilise <code>let</code> ou <code>const</code>&nbsp;: c&rsquo;est plus sûr.</p>',
      '<ul><li>un</li><li>deux</li></ul>',
      '<table><tr><th>Mot-clé</th><th>Portée</th></tr><tr><td>var</td><td>fonction</td></tr></table>',
      '<pre><code>const x = 1;\nif (x &lt; 2) {\n  console.log(x);\n}</code></pre>',
    ].join('');
    const blocks = htmlToBlocks(html);
    expect(blocks).toEqual([
      { kind: 'heading', text: 'Les variables' },
      { kind: 'heading', text: 'Déclarer une variable' },
      { kind: 'text', text: 'On utilise `let` ou `const` : c’est plus sûr.' },
      { kind: 'text', text: '- un' },
      { kind: 'text', text: '- deux' },
      { kind: 'text', text: 'Mot-clé | Portée' },
      { kind: 'text', text: 'var | fonction' },
      { kind: 'code', text: 'const x = 1;\nif (x < 2) {\n  console.log(x);\n}' },
    ]);
  });

  it('keeps a long bold sentence inside a paragraph as text', () => {
    const blocks = htmlToBlocks('<p><strong>Bienvenue !</strong> Vous vous lancez dans le web.</p>');
    expect(blocks).toEqual([{ kind: 'text', text: 'Bienvenue ! Vous vous lancez dans le web.' }]);
  });

  it('decodes numeric and named entities', () => {
    expect(decodeEntities('&#233;t&#xE9; &laquo;ok&raquo; &unknown;')).toBe('été «ok» &unknown;');
  });
});

describe('chunkBlocks', () => {
  it('groups paragraphs up to the target size, under their heading', () => {
    const html = `<h3>A</h3>${[1, 2, 3, 4, 5, 6].map((n) => para(n)).join('')}<h3>B</h3>${para(7)}`;
    const chunks = chunkBlocks(htmlToBlocks(html));
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks.every((c) => c.text.length <= MAX_CHARS)).toBe(true);
    expect(chunks.filter((c) => c.heading === 'A').length).toBeGreaterThanOrEqual(2);
    expect(chunks[chunks.length - 1]).toMatchObject({ heading: 'B' });
    expect(chunks.map((c) => c.index)).toEqual(chunks.map((_c, i) => i));
  });

  it('repeats a short last paragraph at the start of the next passage', () => {
    const chunks = chunkBlocks(htmlToBlocks([1, 2, 3, 4, 5].map((n) => para(n, 280)).join('')));
    expect(chunks.length).toBe(2);
    const lastOfFirst = chunks[0].text.split('\n').pop()!;
    expect(chunks[1].text.startsWith(lastOfFirst)).toBe(true);
  });

  it('cuts a block longer than the limit', () => {
    const long = `<p>${'Une phrase assez longue pour remplir. '.repeat(150)}</p>`;
    const chunks = chunkBlocks(htmlToBlocks(long));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.text.length <= MAX_CHARS)).toBe(true);
  });

  it('renders code blocks as fenced code', () => {
    const [chunk] = chunkBlocks(htmlToBlocks('<p>Exemple :</p><pre>npm install</pre>'));
    expect(chunk.text).toBe('Exemple :\n```\nnpm install\n```');
  });
});

describe('chunkLesson', () => {
  it('indexes text lessons, practical work and video descriptions', () => {
    expect(chunkLesson({ type: 'text', content: { body: { fr: '<p>Le HTML structure la page.</p>' } } }))
      .toEqual([{ index: 0, heading: null, text: 'Le HTML structure la page.' }]);
    expect(chunkLesson({ type: 'practical', content: { body: { fr: 'Énoncé : créez index.html.\n\nLivrable : le fichier.' } } })[0].text)
      .toBe('Énoncé : créez index.html.\nLivrable : le fichier.');
    expect(chunkLesson({ type: 'video', content: { description: { fr: 'Visite des outils F12.' } } })[0].text)
      .toBe('Vidéo : Visite des outils F12.');
  });

  it('never indexes quizzes, nor documents without text', () => {
    const quiz = { questions: [{ text: { fr: 'Q ?' }, options: [{ text: { fr: 'R' }, isCorrect: true }] }] };
    expect(chunkLesson({ type: 'quiz', content: quiz })).toEqual([]);
    expect(chunkLesson({ type: 'text', content: { documentUrl: 'x.pdf' } })).toEqual([]);
    expect(chunkLesson({ type: 'text', content: null })).toEqual([]);
  });

  it('accepts a body stored as a plain string', () => {
    expect(chunkLesson({ type: 'text', content: { body: '<p>Ancien format</p>' } })[0].text).toBe('Ancien format');
  });
});

describe('embedText', () => {
  it('prefixes the passage with where it sits in the path', () => {
    const text = embedText({ index: 0, heading: 'Portée', text: 'let est limité au bloc.' }, { course: 'JavaScript', module: 'Bases', lesson: 'Variables' });
    expect(text).toBe('JavaScript > Bases > Variables > Portée\nlet est limité au bloc.');
  });
});
