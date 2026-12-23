// ============================================================================
// Quiz pieces shared by lesson quizzes and the path final exam: one question
// at a time with an optional timer, then the score (scored by the server).
// ============================================================================
import { Check, ChevronRight, Clock, RotateCcw, Trophy, XCircle } from 'lucide-react-native';
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { text, type LocalText } from '@/lib/content';
import type { Answers } from '@/lib/learning';

export interface StepQuestion {
  id: string;
  text: LocalText;
  options: { id: string; text: LocalText }[];
  multiple?: boolean;
}

export function QuestionStepper({
  questions,
  timeLimitSeconds,
  submitting,
  error,
  onSubmit,
}: {
  questions: StepQuestion[];
  timeLimitSeconds?: number | null;
  submitting: boolean;
  error?: string;
  onSubmit: (answers: Answers) => void;
}) {
  const theme = useTheme();
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [timeLeft, setTimeLeft] = useState<number | null>(timeLimitSeconds ?? null);

  // Time up sends the answers given so far
  const timeUp = useEffectEvent(() => onSubmit(answers));
  const timed = timeLeft !== null;
  useEffect(() => {
    if (!timed) return;
    const timer = setInterval(() => setTimeLeft((t) => (t === null ? null : Math.max(0, t - 1))), 1000);
    return () => clearInterval(timer);
  }, [timed]);
  useEffect(() => {
    if (timeLeft === 0) timeUp();
  }, [timeLeft]);

  const q = questions[current];
  const isLast = current + 1 >= questions.length;
  const answered = questions.filter((x) => answers[x.id]?.length).length;

  const choose = (optionId: string) =>
    setAnswers((prev) => {
      if (!q.multiple) return { ...prev, [q.id]: [optionId] };
      const chosen = prev[q.id] ?? [];
      return {
        ...prev,
        [q.id]: chosen.includes(optionId) ? chosen.filter((id) => id !== optionId) : [...chosen, optionId],
      };
    });

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={[styles.bar, { borderColor: theme.border }]}>
        <Text style={[styles.counter, { color: theme.textSecondary }]}>
          Question {current + 1} / {questions.length}
        </Text>
        {timeLeft !== null ? (
          <View style={styles.timer}>
            <Clock size={14} color={timeLeft < 30 ? theme.danger : theme.textSecondary} />
            <Text style={[styles.timerText, { color: timeLeft < 30 ? theme.danger : theme.textSecondary }]}>
              {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
        <View style={[styles.fill, { width: `${((current + 1) / questions.length) * 100}%` }]} />
      </View>

      <View style={{ padding: Spacing.three, gap: Spacing.three }}>
        <Text style={[styles.question, { color: theme.text }]}>{text(q.text)}</Text>
        {q.multiple ? (
          <Text style={[styles.hint, { color: theme.textSecondary }]}>Plusieurs réponses possibles</Text>
        ) : null}

        <View style={{ gap: Spacing.two }} accessibilityRole={q.multiple ? undefined : 'radiogroup'}>
          {q.options.map((opt) => {
            const chosen = !!answers[q.id]?.includes(opt.id);
            return (
              <Pressable
                key={opt.id}
                accessibilityRole={q.multiple ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: chosen }}
                onPress={() => choose(opt.id)}
                style={[
                  styles.option,
                  {
                    borderColor: chosen ? theme.tint : theme.border,
                    backgroundColor: chosen ? `${Brand.blue}12` : theme.card,
                  },
                ]}>
                <View
                  style={[
                    styles.mark,
                    q.multiple ? { borderRadius: 6 } : { borderRadius: 11 },
                    { borderColor: chosen ? theme.tint : theme.textMuted },
                  ]}>
                  {chosen ? (
                    q.multiple ? (
                      <Check size={14} color={theme.tint} strokeWidth={3} />
                    ) : (
                      <View style={[styles.dot, { backgroundColor: theme.tint }]} />
                    )
                  ) : null}
                </View>
                <Text style={[styles.optionText, { color: theme.text }]}>{text(opt.text)}</Text>
              </Pressable>
            );
          })}
        </View>

        {error ? <Text style={[styles.error, { color: theme.danger }]}>{error}</Text> : null}

        <View style={styles.nav}>
          <Button
            label="Précédent"
            variant="ghost"
            disabled={current === 0}
            onPress={() => setCurrent((c) => Math.max(0, c - 1))}
            style={{ flex: 1 }}
          />
          {isLast ? (
            <Button
              label={`Valider (${answered}/${questions.length})`}
              variant="success"
              loading={submitting}
              disabled={answered === 0}
              onPress={() => onSubmit(answers)}
              style={{ flex: 1.4 }}
            />
          ) : (
            <Button
              label="Suivante"
              icon={<ChevronRight size={18} color="#fff" />}
              iconAfter
              onPress={() => setCurrent((c) => c + 1)}
              style={{ flex: 1.4 }}
            />
          )}
        </View>
      </View>
    </View>
  );
}

/** Score circle, verdict and the next step */
export function ScoreCard({
  score,
  passed,
  passingScore,
  detail,
  onRetry,
  children,
}: {
  score: number;
  passed: boolean;
  passingScore: number;
  detail?: string;
  onRetry?: () => void;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const color = passed ? Brand.green : theme.danger;
  return (
    <View style={[styles.card, styles.score, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={[styles.circle, { borderColor: color }]}>
        {passed ? <Trophy size={22} color={color} /> : <XCircle size={22} color={color} />}
        <Text style={[styles.scoreValue, { color }]}>{score} %</Text>
      </View>
      <Text style={[styles.verdict, { color: theme.text }]}>{passed ? 'Bravo, c’est réussi !' : 'Pas encore…'}</Text>
      <Text style={[styles.hint, { color: theme.textSecondary, textAlign: 'center' }]}>
        {passed
          ? `Vous avez obtenu ${score} % (minimum ${passingScore} %).`
          : `Il faut au moins ${passingScore} % : vous avez obtenu ${score} %. Relisez les leçons puis réessayez.`}
        {detail ? `\n${detail}` : ''}
      </Text>
      {children}
      {!passed && onRetry ? (
        <Button label="Réessayer" icon={<RotateCcw size={18} color="#fff" />} onPress={onRetry} />
      ) : null}
    </View>
  );
}

/** Each question with the right answers and the explanation */
export function QuizReview({
  questions,
  results,
}: {
  questions: StepQuestion[];
  results: {
    questionId: string;
    chosenOptionIds: string[];
    correct: boolean;
    correctOptionIds: string[];
    explanation?: LocalText;
  }[];
}) {
  const theme = useTheme();
  const byId = new Map(results.map((r) => [r.questionId, r]));
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Text style={[styles.reviewTitle, { color: theme.text, borderColor: theme.border }]}>Correction</Text>
      {questions.map((q, i) => {
        const r = byId.get(q.id);
        return (
          <View key={q.id} style={[styles.reviewItem, { borderColor: theme.border }]}>
            <View style={{ flexDirection: 'row', gap: Spacing.two }}>
              <View style={[styles.badge, { backgroundColor: r?.correct ? Brand.green : theme.danger }]}>
                <Text style={styles.badgeText}>{r?.correct ? '✓' : '✗'}</Text>
              </View>
              <Text style={[styles.reviewQuestion, { color: theme.text }]}>
                {i + 1}. {text(q.text)}
              </Text>
            </View>
            {q.options.map((opt) => {
              const right = !!r?.correctOptionIds?.includes(opt.id);
              const chosen = !!r?.chosenOptionIds?.includes(opt.id);
              if (!right && !chosen) return null;
              return (
                <Text
                  key={opt.id}
                  style={[
                    styles.reviewOption,
                    right
                      ? { color: Brand.green, backgroundColor: `${Brand.green}14` }
                      : { color: theme.danger, backgroundColor: `${theme.danger}14` },
                  ]}>
                  <Text style={!right && { textDecorationLine: 'line-through' }}>{text(opt.text)}</Text>
                  {chosen ? <Text style={{ fontWeight: '500' }}>{'  (votre réponse)'}</Text> : null}
                </Text>
              );
            })}
            {r?.explanation && text(r.explanation) ? (
              <Text style={[styles.explanation, { color: theme.text, backgroundColor: theme.backgroundElement }]}>
                {text(r.explanation)}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  counter: { fontSize: 13, fontWeight: '700' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timerText: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  track: { height: 4 },
  fill: { height: 4, backgroundColor: Brand.blue },
  question: { fontSize: 18, fontWeight: '800', lineHeight: 25 },
  hint: { fontSize: 13, fontWeight: '600', lineHeight: 19 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1.5,
    borderRadius: Radius.sm + 4,
    padding: Spacing.three,
    minHeight: 54,
  },
  mark: { width: 22, height: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 11, height: 11, borderRadius: 6 },
  optionText: { flex: 1, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  error: { fontSize: 14, fontWeight: '600' },
  nav: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  score: { alignItems: 'center', padding: Spacing.four, gap: Spacing.three },
  circle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  scoreValue: { fontSize: 24, fontWeight: '900' },
  verdict: { fontSize: 20, fontWeight: '900' },
  reviewTitle: { fontSize: 17, fontWeight: '800', padding: Spacing.three, borderBottomWidth: 1 },
  reviewItem: { padding: Spacing.three, gap: Spacing.two, borderBottomWidth: 1 },
  badge: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  reviewQuestion: { flex: 1, fontSize: 15, fontWeight: '700', lineHeight: 21 },
  reviewOption: {
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: Spacing.two + 4,
    paddingVertical: Spacing.two,
    borderRadius: Radius.sm,
    marginLeft: 30,
    overflow: 'hidden',
  },
  explanation: {
    fontSize: 13,
    lineHeight: 19,
    padding: Spacing.two + 4,
    borderRadius: Radius.sm,
    marginLeft: 30,
    overflow: 'hidden',
  },
});
