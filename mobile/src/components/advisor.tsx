// ============================================================================
// Orientation advisor, at the end of a skills test: the same guided talk as
// on the website (diagnosis, goal, weekly time, full path or gaps only), then
// the training plan built by the API from real courses. In the app the plan
// shows no prices: premium courses are marked as such, free ones start here.
// ============================================================================
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { BookOpen, Clock, GraduationCap, Map as MapIcon, PlayCircle, RotateCcw, Target } from 'lucide-react-native';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { text } from '@/lib/content';
import { queryClient } from '@/lib/queries';
import { useAdvice, type Advice, type CourseStatus, type PlanCourse } from '@/lib/skills';

type Goal = 'job' | 'cert' | 'grow' | 'switch';
type Mode = 'complete' | 'targeted';

const GOALS: { key: Goal; label: string }[] = [
  { key: 'job', label: 'Décrocher un emploi' },
  { key: 'cert', label: 'Obtenir une certification' },
  { key: 'grow', label: 'Progresser dans mon poste' },
  { key: 'switch', label: 'Me reconvertir' },
];

const PACES: { hours: number; label: string }[] = [
  { hours: 3, label: '2 à 3 h par semaine' },
  { hours: 5, label: 'Environ 5 h par semaine' },
  { hours: 10, label: '10 h ou plus par semaine' },
];

const STATUS: Record<CourseStatus, { label: string; color: string }> = {
  priority: { label: 'Priorité', color: '#DC2626' },
  certprep: { label: 'Préparation à l’examen', color: '#4F46E5' },
  reinforce: { label: 'À renforcer', color: '#D97706' },
  foundation: { label: 'Les bases', color: '#0284C7' },
  next: { label: 'Pour aller plus loin', color: '#6B7280' },
  mastered: { label: 'Déjà acquis', color: '#059669' },
  capstone: { label: 'Projet final et certificat', color: Brand.violet },
};

function duration(hours: number, perWeek: number): string {
  const weeks = Math.max(1, Math.ceil(hours / perWeek));
  if (weeks <= 8) return `${weeks} semaine${weeks > 1 ? 's' : ''}`;
  return `${Math.round(weeks / 4.3)} mois`;
}

function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

function diagnosis(a: Advice): string {
  const strong = a.domains
    .filter((d) => d.status === 'strong')
    .slice(-3)
    .reverse()
    .map((d) => d.label.toLowerCase());
  const weak = a.domains
    .filter((d) => d.status === 'weak')
    .slice(0, 3)
    .map((d) => d.label.toLowerCase());
  const level = a.score.level ? ` : niveau ${a.score.level}` : '';
  const head = `Vous obtenez ${a.score.pct} %${level}.`;
  if (a.track.kind === 'cert' && a.score.readiness != null) {
    const ready =
      a.score.readiness >= 80
        ? 'vous êtes proche du niveau attendu le jour de l’examen'
        : 'il reste du chemin avant de vous présenter à l’examen officiel';
    return `${head} Votre indice de préparation est de ${a.score.readiness} %, ${ready}.${weak.length ? ` Les domaines à travailler en priorité : ${list(weak)}.` : ''}`;
  }
  if (a.profile === 'beginner') {
    return `${head} C’est un vrai point de départ : les bases sont à construire${weak.length ? `, notamment en ${list(weak)}` : ''}. Bonne nouvelle, notre parcours est conçu exactement pour cela, pas à pas.`;
  }
  if (a.profile === 'intermediate') {
    return `${head} Vous avez des acquis${strong.length ? ` solides en ${list(strong)}` : ''}.${weak.length ? ` Quelques domaines freinent encore votre progression : ${list(weak)}.` : ''}`;
  }
  return `${head} Très beau résultat${strong.length ? `, vous êtes à l’aise en ${list(strong)}` : ''}.${weak.length ? ` Pour viser l’excellence, il vous reste ${list(weak)}.` : ' Il vous reste à le prouver par une certification.'}`;
}

function goalReply(goal: Goal, a: Advice): string {
  switch (goal) {
    case 'job':
      return 'Excellent objectif. Les recruteurs regardent surtout ce que vous savez faire : le parcours se termine par un projet réaliste et un certificat vérifiable, à présenter en entretien.';
    case 'cert':
      return a.track.kind === 'cert'
        ? 'Parfait. Le cours de préparation suit le programme officiel de l’examen, domaine par domaine, avec des examens blancs pour vous entraîner.'
        : 'Parfait. Le parcours complet se termine par un projet, une soutenance et un examen qui délivrent le certificat Topnet Solutions, vérifiable en ligne.';
    case 'grow':
      return 'Bonne idée : en ciblant vos points faibles, vous gagnez vite en efficacité au quotidien, sans réapprendre ce que vous maîtrisez déjà.';
    default:
      return 'Une reconversion se prépare pas à pas : le parcours part des bases et vous accompagne jusqu’à un projet complet, idéal pour un premier portfolio.';
  }
}

function suggestedMode(goal: Goal, a: Advice): Mode {
  return goal === 'switch' || goal === 'job' || a.profile === 'beginner' ? 'complete' : 'targeted';
}

// ---------------------------------------------------------------------------
// Conversation
// ---------------------------------------------------------------------------

type Message =
  | { id: number; from: 'advisor' | 'user'; text: string }
  | { id: number; from: 'plan'; mode: Mode; perWeek: number }
  | { id: number; from: 'domains' };

interface Choice {
  key: string;
  label: string;
  hint?: string;
  onPick: () => void;
}

const TYPING_MS = 600;

export function OrientationAdvisor({ attemptId }: { attemptId: string }) {
  const theme = useTheme();
  const advice = useAdvice(attemptId);
  const [messages, setMessages] = useState<Message[]>([]);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [typing, setTyping] = useState(false);
  const answers = useRef<{ goal?: Goal; perWeek?: number; mode?: Mode }>({});
  const nextId = useRef(0);
  const started = useRef(false);

  type NewMessage =
    { from: 'advisor' | 'user'; text: string } | { from: 'plan'; mode: Mode; perWeek: number } | { from: 'domains' };
  const push = (m: NewMessage) => setMessages((prev) => [...prev, { ...m, id: nextId.current++ } as Message]);

  const say = async (lines: NewMessage[], next: Choice[] = []) => {
    setChoices([]);
    for (const line of lines) {
      setTyping(true);
      await new Promise((r) => setTimeout(r, TYPING_MS));
      setTyping(false);
      push(line);
    }
    setChoices(next);
  };

  const answer = (label: string) => {
    setChoices([]);
    push({ from: 'user', text: label });
  };

  const askGoal = (a: Advice) =>
    say(
      [{ from: 'advisor', text: 'Pour vous orienter au mieux : quel est votre objectif principal ?' }],
      GOALS.map((g) => ({
        key: g.key,
        label: g.label,
        onPick: () => {
          answer(g.label);
          answers.current.goal = g.key;
          void say([{ from: 'advisor', text: goalReply(g.key, a) }]).then(() => askPace(a));
        },
      })),
    );

  const askPace = (a: Advice, thenPlan = false) =>
    say(
      [{ from: 'advisor', text: 'Combien de temps pouvez-vous consacrer à votre formation chaque semaine ?' }],
      PACES.map((p) => ({
        key: String(p.hours),
        label: p.label,
        onPick: () => {
          answer(p.label);
          answers.current.perWeek = p.hours;
          if (thenPlan) showPlan(a);
          else askMode(a);
        },
      })),
    );

  const askMode = (a: Advice) => {
    if (!a.targetedCourseIds.length) {
      answers.current.mode = 'complete';
      showPlan(a);
      return;
    }
    const suggested = suggestedMode(answers.current.goal ?? 'grow', a);
    const pick = (mode: Mode, label: string) => () => {
      answer(label);
      answers.current.mode = mode;
      showPlan(a);
    };
    void say(
      [{ from: 'advisor', text: 'Dernière question : comment préférez-vous avancer ?' }],
      [
        {
          key: 'complete',
          label: 'Le parcours complet certifiant',
          hint: suggested === 'complete' ? 'Conseillé' : undefined,
          onPick: pick('complete', 'Le parcours complet certifiant'),
        },
        {
          key: 'targeted',
          label: 'Seulement mes points faibles',
          hint: suggested === 'targeted' ? 'Conseillé' : undefined,
          onPick: pick('targeted', 'Seulement mes points faibles'),
        },
      ],
    );
  };

  const showPlan = (a: Advice) => {
    const { goal = 'grow', perWeek = 5, mode = 'complete' } = answers.current;
    const hours = mode === 'complete' ? a.hours.complete : a.hours.targeted;
    const closing =
      goal === 'switch' || a.profile === 'beginner'
        ? a.freeCourse
          ? 'Le plus important, c’est de commencer : le premier cours est gratuit, lancez-vous dès aujourd’hui.'
          : 'Le plus important, c’est de commencer : lancez-vous dès aujourd’hui.'
        : goal === 'cert'
          ? 'Avec une préparation régulière, vous mettez toutes les chances de votre côté le jour de l’examen.'
          : 'Chaque semaine compte : en vous y mettant maintenant, vous verrez vite la différence dans votre travail.';
    const other: Mode = mode === 'complete' ? 'targeted' : 'complete';
    const canSwitch = other === 'targeted' ? a.targetedCourseIds.length > 0 : a.courses.length > 0;
    void say(
      [
        {
          from: 'advisor',
          text: `Voici ce que je vous propose : ${hours} heures de formation, soit environ ${duration(hours, perWeek)} à votre rythme.`,
        },
        { from: 'plan', mode, perWeek },
        { from: 'advisor', text: closing },
      ],
      [
        ...(canSwitch
          ? [
              {
                key: 'other',
                label: other === 'complete' ? 'Voir le parcours complet' : 'Voir seulement mes points faibles',
                onPick: () => {
                  answer(
                    other === 'complete'
                      ? 'Montrez-moi le parcours complet'
                      : 'Montrez-moi seulement mes points faibles',
                  );
                  answers.current.mode = other;
                  showPlan(a);
                },
              },
            ]
          : []),
        {
          key: 'pace',
          label: 'Changer mon rythme',
          onPick: () => {
            answer('Je voudrais changer mon rythme');
            void askPace(a, true);
          },
        },
        {
          key: 'restart',
          label: 'Recommencer',
          onPick: () => {
            answer('Recommencer');
            answers.current = {};
            void askGoal(a);
          },
        },
      ],
    );
  };

  const open = useEffectEvent((a: Advice) => {
    void say([
      {
        from: 'advisor',
        text: `Bonjour${a.firstName ? ` ${a.firstName}` : ''} ! Je suis votre conseiller d’orientation Topnet. ${diagnosis(a)}`,
      },
      ...(a.domains.length ? [{ from: 'domains' as const }] : []),
    ]).then(() => askGoal(a));
  });
  useEffect(() => {
    if (advice.data && !started.current) {
      started.current = true;
      open(advice.data);
    }
  }, [advice.data]);

  if (advice.isPending || advice.error || !advice.data) return null;
  const a = advice.data;

  return (
    <View style={[styles.box, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.head}>
        <View style={styles.avatar}>
          <GraduationCap size={20} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headTitle, { color: theme.text }]}>Conseiller d’orientation</Text>
          <Text style={[styles.headSub, { color: theme.textSecondary }]}>
            Un plan de formation sur mesure, d’après votre résultat
          </Text>
        </View>
      </View>

      <View style={{ gap: Spacing.two }}>
        {messages.map((m) =>
          m.from === 'plan' ? (
            <PlanCard key={m.id} advice={a} mode={m.mode} perWeek={m.perWeek} />
          ) : m.from === 'domains' ? (
            <DomainsBubble key={m.id} advice={a} />
          ) : (
            <View
              key={m.id}
              style={[
                styles.bubble,
                m.from === 'user'
                  ? [styles.userBubble, { backgroundColor: Brand.blue }]
                  : [styles.advisorBubble, { backgroundColor: theme.backgroundElement }],
              ]}>
              <Text style={[styles.bubbleText, { color: m.from === 'user' ? '#fff' : theme.text }]}>{m.text}</Text>
            </View>
          ),
        )}
        {typing ? (
          <View style={[styles.bubble, styles.advisorBubble, { backgroundColor: theme.backgroundElement }]}>
            <Text style={[styles.bubbleText, { color: theme.textSecondary }]}>…</Text>
          </View>
        ) : null}
      </View>

      {choices.length ? (
        <View style={styles.choices}>
          {choices.map((c) => (
            <Pressable
              key={c.key}
              accessibilityRole="button"
              onPress={c.onPick}
              style={({ pressed }) => [
                styles.choice,
                { borderColor: theme.tint, backgroundColor: pressed ? `${Brand.blue}14` : theme.card },
              ]}>
              {c.key === 'restart' ? (
                <RotateCcw size={14} color={theme.tint} />
              ) : c.key === 'pace' ? (
                <Clock size={14} color={theme.tint} />
              ) : c.key === 'other' ? (
                <Target size={14} color={theme.tint} />
              ) : null}
              <Text style={[styles.choiceText, { color: theme.tint }]}>{c.label}</Text>
              {c.hint ? (
                <View style={[styles.hint, { backgroundColor: Brand.green }]}>
                  <Text style={styles.hintText}>{c.hint}</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function DomainsBubble({ advice }: { advice: Advice }) {
  const theme = useTheme();
  const weak = advice.domains.filter((d) => d.status === 'weak');
  const strong = advice.domains.filter((d) => d.status === 'strong');
  const shown = [...strong.slice(-2).reverse(), ...weak.slice(0, 3)];
  if (!shown.length) return null;
  return (
    <View style={[styles.bubble, styles.advisorBubble, { backgroundColor: theme.backgroundElement, gap: Spacing.two }]}>
      {shown.map((d) => (
        <View key={d.code} style={{ gap: 4 }}>
          <View style={styles.domainHead}>
            <Text style={[styles.domainLabel, { color: theme.text }]} numberOfLines={1}>
              {d.status === 'strong' ? 'Point fort' : 'À travailler'} · {d.label}
            </Text>
            <Text style={[styles.domainPct, { color: theme.text }]}>{d.pct} %</Text>
          </View>
          <View style={[styles.bar, { backgroundColor: theme.border }]}>
            <View
              style={[
                styles.barFill,
                { width: `${d.pct}%`, backgroundColor: d.status === 'strong' ? '#10B981' : '#EF4444' },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

function PlanCard({ advice, mode, perWeek }: { advice: Advice; mode: Mode; perWeek: number }) {
  const theme = useTheme();
  const targetedIds = new Set(advice.targetedCourseIds);
  const courses = mode === 'complete' ? advice.courses : advice.courses.filter((c) => targetedIds.has(c.id));
  const hours = mode === 'complete' ? advice.hours.complete : advice.hours.targeted;
  const free = advice.freeCourse;

  const startFree = useMutation({
    mutationFn: async (course: PlanCourse) => {
      // Already enrolled: the course page opens all the same
      await api('/learning/enrollments', { method: 'POST', body: { courseId: course.id } }).catch(() => undefined);
      return course;
    },
    onSuccess: (course) => {
      void queryClient.invalidateQueries({ queryKey: ['enrollments'] });
      router.push({ pathname: '/course/[id]', params: { id: course.id } });
    },
  });

  return (
    <View style={[styles.plan, { borderColor: `${Brand.blue}30`, backgroundColor: theme.card }]}>
      <View style={styles.planHead}>
        <Text style={styles.planEyebrow}>VOTRE PLAN PERSONNALISÉ</Text>
        <Text style={styles.planTitle}>
          {mode === 'complete'
            ? advice.path
              ? text(advice.path.title)
              : `Parcours ${text(advice.track.shortName)}`
            : 'Combler vos points faibles'}
        </Text>
      </View>
      <View style={styles.stats}>
        <Stat value={String(courses.length)} label="cours" />
        <Stat value={`${hours} h`} label="de formation" />
        <Stat value={duration(hours, perWeek)} label="à votre rythme" />
      </View>
      <View style={{ paddingHorizontal: Spacing.three }}>
        {courses.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })}
            style={[styles.course, { borderColor: theme.border, opacity: c.status === 'mastered' ? 0.6 : 1 }]}>
            <BookOpen size={16} color={theme.tint} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.courseTitle, { color: theme.text }]} numberOfLines={2}>
                {text(c.title)}
              </Text>
              <View style={styles.tags}>
                <Text
                  style={[styles.tag, { color: STATUS[c.status].color, borderColor: `${STATUS[c.status].color}55` }]}>
                  {STATUS[c.status].label}
                </Text>
                {c.score != null && c.status !== 'certprep' ? (
                  <Text style={[styles.small, { color: theme.textSecondary }]}>votre score : {c.score} %</Text>
                ) : null}
                {c.owned ? (
                  <Text style={[styles.tag, { color: '#fff', backgroundColor: '#059669', borderColor: '#059669' }]}>
                    Déjà inscrit
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Text style={[styles.small, { color: theme.textSecondary }]}>{c.estimatedHours ?? '-'} h</Text>
              <Text style={[styles.small, { color: c.isPaid ? theme.textSecondary : Brand.green, fontWeight: '800' }]}>
                {c.isPaid ? 'Premium' : 'Gratuit'}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
      <View style={{ padding: Spacing.three, gap: Spacing.two }}>
        {free ? (
          <Text style={[styles.small, { color: theme.textSecondary, textAlign: 'center' }]}>
            Premier cours offert : {text(free.title).split(':')[0]}
          </Text>
        ) : null}
        {free ? (
          <Button
            label="Commencer gratuitement"
            variant="success"
            icon={<PlayCircle size={18} color="#fff" />}
            loading={startFree.isPending}
            onPress={() => startFree.mutate(free)}
          />
        ) : null}
        {advice.path && mode === 'complete' ? (
          <Button
            label="Voir le parcours"
            variant="ghost"
            icon={<MapIcon size={18} color={theme.tint} />}
            onPress={() => router.push({ pathname: '/path/[slug]', params: { slug: advice.path!.slug } })}
          />
        ) : null}
      </View>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.backgroundElement }]}>
      <Text style={[styles.statValue, { color: theme.text }]}>{value}</Text>
      <Text style={[styles.small, { color: theme.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Brand.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: { fontSize: 16, fontWeight: '900' },
  headSub: { fontSize: 12, fontWeight: '600' },
  bubble: { paddingHorizontal: Spacing.three, paddingVertical: 10, borderRadius: 18, maxWidth: '92%' },
  advisorBubble: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  userBubble: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleText: { fontSize: 14, lineHeight: 21 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: Radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  choiceText: { fontSize: 14, fontWeight: '700' },
  hint: { borderRadius: Radius.pill, paddingHorizontal: 6, paddingVertical: 1 },
  hintText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  domainHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  domainLabel: { flex: 1, fontSize: 13, fontWeight: '600' },
  domainPct: { fontSize: 13, fontWeight: '800' },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', width: 240, maxWidth: '100%' },
  barFill: { height: 6, borderRadius: 3 },
  plan: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  planHead: { backgroundColor: Brand.night, paddingHorizontal: Spacing.three, paddingVertical: 12 },
  planEyebrow: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  planTitle: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 2 },
  stats: { flexDirection: 'row', gap: Spacing.two, padding: Spacing.three, paddingBottom: Spacing.two },
  stat: { flex: 1, alignItems: 'center', borderRadius: Radius.sm, paddingVertical: Spacing.two },
  statValue: { fontSize: 16, fontWeight: '900' },
  course: {
    flexDirection: 'row',
    gap: Spacing.two + 4,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  courseTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  tag: {
    fontSize: 11,
    fontWeight: '700',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  small: { fontSize: 12, fontWeight: '600' },
});
