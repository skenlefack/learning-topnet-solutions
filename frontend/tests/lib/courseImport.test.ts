// ============================================================================
// Topnet Solutions Academy — Course import from the writing format
// ============================================================================
import { describe, it, expect } from 'vitest';
import { parseCourseText, markdownToHtml, parseMinutes } from '@/lib/courseImport';

const SAMPLE = `# COURS : Modélisation UML
Titre EN : UML Modelling
Slug : modelisation-uml
Niveau : Débutant
Catégorie : Génie logiciel
Durée : 6 h
Score de réussite : 75 %
Mots-clés : UML, Conception, diagrammes
Tarif : Payant – 5 000 XAF
Image : modelisation-uml.jpg

## Résumé
FR : Apprenez à concevoir un logiciel avec UML.
EN : Learn to design software with UML.

## Description
[FR]
Ce cours couvre **les diagrammes**.
- cas d'utilisation
- classes
[EN]
This course covers *diagrams*.

---
## MODULE 1 : Introduction à UML (45 min)
Titre EN : Introduction to UML

### LEÇON 1.1 : Pourquoi modéliser ? [Texte – 15 min]
Titre EN : Why model?
[FR]
#### Objectifs
Comprendre l'intérêt.
[EN]
Understand why.

### LEÇON 1.2 : Présentation d'UML [Vidéo – 10 min]
Lien : https://www.youtube.com/watch?v=abc
Résumé : Les bases d'UML.

### LEÇON 1.3 : Support de cours [Document – 20 min]
Fichier : uml-module1.pdf

---
## MODULE 2 : Cas d'utilisation

### LEÇON 2.1 : TP – Bibliothèque [Pratique – 1 h]
Énoncé : modélisez une bibliothèque.
Livrable attendu : un diagramme.

### LEÇON 2.2 : Quiz du module 2 [Quiz – 10 min]
Note de réussite : 60 %

Q1. Qu'est-ce qu'un acteur en UML ?
EN : What is an actor in UML?
- [ ] Une classe du système
- [x] Un rôle externe
EN : An external role
Explication : il est extérieur au système.
EN : it is outside the system.

Q2. Un cas d'utilisation décrit…
- [x] un service rendu
- [ ] une table
`;

describe('parseCourseText', () => {
  const { course, issues } = parseCourseText(SAMPLE);

  it('reads the course sheet', () => {
    expect(course).toMatchObject({
      title: { fr: 'Modélisation UML', en: 'UML Modelling' },
      slug: 'modelisation-uml',
      level: 'beginner',
      category: 'Génie logiciel',
      estimatedHours: 6,
      passingScore: 75,
      tags: ['uml', 'conception', 'diagrammes'],
      isPaid: true,
      price: 5000,
      imageName: 'modelisation-uml.jpg',
      summary: { fr: 'Apprenez à concevoir un logiciel avec UML.', en: 'Learn to design software with UML.' },
    });
    expect(course.descriptionHtml.fr).toBe("<p>Ce cours couvre <strong>les diagrammes</strong>.</p>\n<ul><li>cas d'utilisation</li><li>classes</li></ul>");
    expect(course.descriptionHtml.en).toBe('<p>This course covers <em>diagrams</em>.</p>');
  });

  it('reads modules and lessons of every type', () => {
    expect(course.modules).toHaveLength(2);
    const [m1, m2] = course.modules;
    expect(m1).toMatchObject({ title: { fr: 'Introduction à UML', en: 'Introduction to UML' }, estimatedMinutes: 45 });
    expect(m1.lessons.map((l) => l.type)).toEqual(['text', 'video', 'document']);

    const [text, video, doc] = m1.lessons;
    expect(text).toMatchObject({ title: { fr: 'Pourquoi modéliser ?', en: 'Why model?' }, durationMinutes: 15 });
    expect(text.body).toEqual({ fr: "<h3>Objectifs</h3>\n<p>Comprendre l'intérêt.</p>", en: '<p>Understand why.</p>' });
    expect(video).toMatchObject({ videoUrl: 'https://www.youtube.com/watch?v=abc', body: { fr: "Les bases d'UML." } });
    expect(doc).toMatchObject({ fileName: 'uml-module1.pdf', durationMinutes: 20 });

    const [practical, quiz] = m2.lessons;
    expect(practical).toMatchObject({ type: 'practical', title: { fr: 'TP – Bibliothèque' }, durationMinutes: 60 });
    expect(practical.body?.fr).toBe('Énoncé : modélisez une bibliothèque.\nLivrable attendu : un diagramme.');
    expect(quiz.quiz?.passingScore).toBe(60);
    expect(quiz.quiz?.questions).toHaveLength(2);
  });

  it('reads quiz translations line by line', () => {
    const q1 = parseCourseText(SAMPLE).course.modules[1].lessons[1].quiz!.questions[0];
    expect(q1.text).toEqual({ fr: "Qu'est-ce qu'un acteur en UML ?", en: 'What is an actor in UML?' });
    expect(q1.options[1]).toMatchObject({ isCorrect: true, text: { fr: 'Un rôle externe', en: 'An external role' } });
    expect(q1.explanation).toEqual({ fr: 'il est extérieur au système.', en: 'it is outside the system.' });
  });

  it('only warns about the document to attach', () => {
    expect(issues).toEqual([{ line: 40, level: 'warning', code: 'documentFile', detail: 'uml-module1.pdf' }]);
  });

  it('reports the problems with their line', () => {
    const bad = parseCourseText(`# COURS : Test
Niveau : Facile
Tarif : Gratuit
## MODULE 1 : Un
### LEÇON 1.1 : Sans type
### LEÇON 1.2 : Vidéo [Vidéo]
### LEÇON 1.3 : Quiz [Quiz]
Q1. Question
- [ ] a
- [ ] b
### LEÇON 1.4 : Inconnu [Podcast – 5 min]
`);
    expect(bad.course).toMatchObject({ slug: 'test', isPaid: false, price: null });
    expect(bad.issues.map((i) => [i.line, i.level, i.code])).toEqual([
      [1, 'warning', 'noSlug'],
      [2, 'error', 'badLevel'],
      [5, 'error', 'badLessonHeader'],
      [6, 'warning', 'videoPending'],
      [7, 'error', 'quizIncomplete'],
      [11, 'error', 'unknownType'],
    ]);
  });

  it('needs a title and at least one module', () => {
    const codes = parseCourseText('Slug : x').issues.map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(['noTitle', 'noModules']));
  });

  it('accepts a paid course sold only through offers', () => {
    const { course: c } = parseCourseText('# COURS : Offre\nTarif : Payant (offre)\n## MODULE 1 : A\n### LEÇON 1 : B [Texte]\nx');
    expect(c).toMatchObject({ isPaid: true, price: null });
  });

  it('reads Word raw text (blank lines between paragraphs, bullets dropped)', () => {
    const { course: c, issues: i } = parseCourseText([
      '# COURS : Word', '', 'Slug : cours-word', '', '## MODULE 1 : A', '',
      '### LEÇON 1.1 : Quiz [Quiz – 5 min]', '', 'Q1. Deux plus deux ?', '', '[ ] 3', '', '[x] 4', '',
    ].join('\r\n'));
    expect(i).toEqual([]);
    expect(c.modules[0].lessons[0].quiz?.questions[0].options.map((o) => o.isCorrect)).toEqual([false, true]);
  });
});

describe('markdownToHtml', () => {
  it('escapes HTML and renders the light Markdown', () => {
    expect(markdownToHtml('a <b> & `x<y>`')).toBe('<p>a &lt;b&gt; &amp; <code>x&lt;y&gt;</code></p>');
    expect(markdownToHtml('1. un\n\n2. deux')).toBe('<ol><li>un</li><li>deux</li></ol>');
    expect(markdownToHtml('| A | B |\n|---|---|\n| 1 | 2 |')).toBe('<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>');
    expect(markdownToHtml('```\n<x>\n```')).toBe('<pre><code>&lt;x&gt;</code></pre>');
    expect(markdownToHtml('[site](https://a.cm) [bad](javascript:alert(1))')).toBe('<p><a href="https://a.cm" target="_blank" rel="noopener noreferrer">site</a> [bad](javascript:alert(1))</p>');
  });
});

describe('parseMinutes', () => {
  it('reads minutes and hours', () => {
    expect(parseMinutes('15 min')).toBe(15);
    expect(parseMinutes('1 h')).toBe(60);
    expect(parseMinutes('1 h 30')).toBe(90);
    expect(parseMinutes('1h30')).toBe(90);
    expect(parseMinutes('2 heures')).toBe(120);
  });
});
