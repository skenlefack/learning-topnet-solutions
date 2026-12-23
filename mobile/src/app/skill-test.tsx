// ============================================================================
// A skills test in progress: one question at a time, "I don't know" allowed,
// a grid to jump around. Every answer is kept on the phone at once, the clock
// follows the server's start time, and time up sends what was answered (as on
// the website). Leaving the app is counted, like leaving the tab on the web.
// ============================================================================
import { useMutation } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { ChevronLeft, ChevronRight, Clock, Grid3x3, HelpCircle, Send } from 'lucide-react-native';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, EmptyState, Loading } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import { text } from '@/lib/content';
import { isNetworkError } from '@/lib/offline';
import { queryClient } from '@/lib/queries';
import { saveTest, secondsLeft, submitSkillTest, useSavedTest, type SkillTest } from '@/lib/skills';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function clock(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function SkillTestScreen() {
  const saved = useSavedTest();
  if (saved.isPending) return <Loading />;
  if (!saved.data) {
    return (
      <EmptyState
        title="Aucun test en cours"
        message="Choisissez un test dans l’onglet Tests."
        action={<Button label="Voir les tests" onPress={() => router.replace('/tests')} />}
      />
    );
  }
  return <Runner initial={saved.data} />;
}

function Runner({ initial }: { initial: SkillTest }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [test, setTest] = useState<SkillTest>(initial);
  const [current, setCurrent] = useState(0);
  const [left, setLeft] = useState(() => secondsLeft(initial));
  const [showGrid, setShowGrid] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const sentRef = useRef(false);

  const answers = test.answers ?? {};
  const questions = test.questions;
  const q = questions[current];
  const answered = Object.keys(answers).length;
  const timeUp = left === 0;

  const update = (change: Partial<SkillTest>) =>
    setTest((prev) => {
      const next = { ...prev, ...change };
      void saveTest(next);
      return next;
    });

  const submit = useMutation({
    mutationFn: (up: boolean) => submitSkillTest(test, up),
    onSuccess: async (res) => {
      await saveTest(null);
      void queryClient.invalidateQueries({ queryKey: ['skill-test-saved'] });
      void queryClient.invalidateQueries({ queryKey: ['skill-history'] });
      router.replace({ pathname: '/skills/result/[id]', params: { id: res.attemptId } });
    },
    onError: (err) => {
      // Already sent (an earlier try got through): the result exists
      if (err instanceof ApiError && err.status === 409) {
        void saveTest(null).then(() => {
          void queryClient.invalidateQueries({ queryKey: ['skill-test-saved'] });
          router.replace({ pathname: '/skills/result/[id]', params: { id: test.attemptId } });
        });
      } else {
        sentRef.current = false;
      }
    },
  });

  const send = (up: boolean) => {
    if (sentRef.current) return;
    sentRef.current = true;
    submit.mutate(up);
  };

  // The clock: recomputed from the start time, so it stays right after a pause
  const { startedAt, durationSec } = test;
  useEffect(() => {
    const timer = setInterval(() => setLeft(secondsLeft({ startedAt, durationSec })), 1000);
    return () => clearInterval(timer);
  }, [startedAt, durationSec]);

  const onTimeUp = useEffectEvent(() => send(true));
  useEffect(() => {
    if (timeUp) onTimeUp();
  }, [timeUp]);

  // Leaving the app during the test is reported in the result
  const onAppState = useEffectEvent((state: string) => {
    if (state === 'background') update({ leaves: (test.leaves ?? 0) + 1 });
    if (state === 'active') setLeft(secondsLeft(test));
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => onAppState(state));
    return () => sub.remove();
  }, []);

  const choose = (value: number) => {
    if (timeUp) return;
    update({ answers: { ...answers, [q.id]: value } });
  };

  const error = submit.error
    ? isNetworkError(submit.error)
      ? 'Pas de connexion : vos réponses sont gardées sur le téléphone. Réessayez dès le retour du réseau.'
      : submit.error.message || 'Envoi impossible, réessayez.'
    : '';

  const danger = left < 300;

  return (
    <>
      <Stack.Screen options={{ title: text(test.trackName) }} />
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View style={[styles.bar, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.counter, { color: theme.text }]}>
              Question {current + 1}/{questions.length}
            </Text>
            <Text style={[styles.sub, { color: theme.textSecondary }]}>{answered} répondue(s)</Text>
          </View>
          <View style={[styles.clock, { backgroundColor: danger ? `${theme.danger}18` : theme.backgroundElement }]}>
            <Clock size={15} color={danger ? theme.danger : theme.text} />
            <Text
              accessibilityLabel={`Temps restant ${Math.ceil(left / 60)} minutes`}
              style={[styles.clockText, { color: danger ? theme.danger : theme.text }]}>
              {clock(left)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toutes les questions"
            hitSlop={8}
            onPress={() => setShowGrid((v) => !v)}
            style={[styles.gridButton, { backgroundColor: showGrid ? `${Brand.blue}18` : 'transparent' }]}>
            <Grid3x3 size={22} color={theme.tint} />
          </Pressable>
        </View>
        <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
          <View style={[styles.fill, { width: `${(answered / questions.length) * 100}%` }]} />
        </View>

        <ScrollView contentContainerStyle={{ padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.four }}>
          {showGrid ? (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.grid}>
                {questions.map((x, i) => {
                  const a = answers[x.id];
                  const isCurrent = i === current;
                  return (
                    <Pressable
                      key={x.id}
                      accessibilityLabel={`Question ${i + 1}${a === undefined ? ', sans réponse' : ''}`}
                      onPress={() => {
                        setCurrent(i);
                        setShowGrid(false);
                      }}
                      style={[
                        styles.cell,
                        {
                          backgroundColor:
                            a === undefined ? theme.backgroundElement : a === -1 ? `${Brand.orange}30` : Brand.blue,
                          borderColor: isCurrent ? Brand.orange : 'transparent',
                        },
                      ]}>
                      <Text style={[styles.cellText, { color: a !== undefined && a >= 0 ? '#fff' : theme.text }]}>
                        {i + 1}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[styles.sub, { color: theme.textSecondary }]}>
                Bleu : répondue · orange : « je ne sais pas » · gris : à faire
              </Text>
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.question, { color: theme.text }]}>{text(q.questionText)}</Text>
            <View style={{ gap: Spacing.two }} accessibilityRole="radiogroup">
              {q.options.map((opt, i) => {
                const chosen = answers[q.id] === i;
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: chosen, disabled: timeUp }}
                    onPress={() => choose(i)}
                    style={[
                      styles.option,
                      {
                        borderColor: chosen ? theme.tint : theme.border,
                        backgroundColor: chosen ? `${Brand.blue}12` : theme.card,
                      },
                    ]}>
                    <View style={[styles.letter, { backgroundColor: chosen ? Brand.blue : theme.backgroundElement }]}>
                      <Text style={[styles.letterText, { color: chosen ? '#fff' : theme.textSecondary }]}>
                        {LETTERS[i]}
                      </Text>
                    </View>
                    <Text style={[styles.optionText, { color: theme.text }]}>{text(opt.text)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: answers[q.id] === -1 }}
              onPress={() => choose(-1)}
              style={[
                styles.dontKnow,
                {
                  borderColor: answers[q.id] === -1 ? Brand.orange : theme.border,
                  backgroundColor: answers[q.id] === -1 ? `${Brand.orange}14` : 'transparent',
                },
              ]}>
              <HelpCircle size={16} color={answers[q.id] === -1 ? Brand.orange : theme.textSecondary} />
              <Text style={[styles.dontKnowText, { color: answers[q.id] === -1 ? Brand.orange : theme.textSecondary }]}>
                Je ne sais pas
              </Text>
            </Pressable>
          </View>

          {confirm || timeUp ? (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: Brand.blue }]}>
              <Text style={[styles.confirmTitle, { color: theme.text }]}>
                {timeUp ? 'Temps écoulé' : 'Terminer le test ?'}
              </Text>
              <Text style={[styles.sub, { color: theme.textSecondary, fontSize: 14, lineHeight: 20 }]}>
                {timeUp
                  ? 'Vos réponses sont envoyées pour la correction.'
                  : answered < questions.length
                    ? `Il reste ${questions.length - answered} question(s) sans réponse : elles comptent comme fausses.`
                    : 'Toutes les questions ont une réponse.'}
              </Text>
              {error ? <Text style={[styles.sub, { color: theme.danger, fontSize: 14 }]}>{error}</Text> : null}
              <Button
                label={submit.isPending ? 'Envoi…' : error ? 'Réessayer l’envoi' : 'Envoyer mes réponses'}
                variant="success"
                icon={<Send size={18} color="#fff" />}
                loading={submit.isPending}
                onPress={() => send(timeUp)}
              />
              {!timeUp ? <Button label="Continuer le test" variant="ghost" onPress={() => setConfirm(false)} /> : null}
            </View>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.nav,
            { backgroundColor: theme.card, borderColor: theme.border, paddingBottom: insets.bottom + Spacing.two },
          ]}>
          <Button
            label=""
            accessibilityLabel="Question précédente"
            variant="ghost"
            icon={<ChevronLeft size={20} color={theme.tint} />}
            disabled={current === 0}
            onPress={() => setCurrent((c) => Math.max(0, c - 1))}
            style={{ paddingHorizontal: Spacing.three }}
          />
          {current + 1 < questions.length ? (
            <Button
              label="Suivante"
              icon={<ChevronRight size={18} color="#fff" />}
              iconAfter
              onPress={() => setCurrent((c) => c + 1)}
              style={{ flex: 1 }}
            />
          ) : (
            <Button label="Terminer" variant="success" onPress={() => setConfirm(true)} style={{ flex: 1 }} />
          )}
          {current + 1 < questions.length ? (
            <Button label="Terminer" variant="ghost" onPress={() => setConfirm(true)} />
          ) : null}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  counter: { fontSize: 15, fontWeight: '800' },
  sub: { fontSize: 12, fontWeight: '600' },
  clock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  clockText: { fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
  gridButton: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  track: { height: 4 },
  fill: { height: 4, backgroundColor: Brand.green },
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.three },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: 40, height: 40, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  cellText: { fontSize: 13, fontWeight: '800' },
  question: { fontSize: 17, fontWeight: '700', lineHeight: 25 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1.5,
    borderRadius: Radius.sm + 2,
    padding: Spacing.three,
  },
  letter: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  letterText: { fontSize: 13, fontWeight: '900' },
  optionText: { flex: 1, fontSize: 15, lineHeight: 21 },
  dontKnow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: Radius.sm + 2,
    minHeight: 44,
  },
  dontKnowText: { fontSize: 14, fontWeight: '700' },
  confirmTitle: { fontSize: 17, fontWeight: '900' },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
