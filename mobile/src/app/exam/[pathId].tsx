// ============================================================================
// Final exam of a learning path: questions drawn from every course, 2 minutes
// per question, scored by the server; passing issues the certificate.
// ============================================================================
import { useMutation } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Award, Clock, HelpCircle, Target } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { QuestionStepper, ScoreCard } from '@/components/quiz';
import { Button } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import { text } from '@/lib/content';
import { answerPayload, startPathExam, submitPathExam, type PathExam } from '@/lib/learning';
import { queryClient } from '@/lib/queries';

export default function ExamScreen() {
  const theme = useTheme();
  const { pathId } = useLocalSearchParams<{ pathId: string }>();
  const [exam, setExam] = useState<PathExam | null>(null);

  const start = useMutation({
    mutationFn: () => startPathExam(pathId),
    onSuccess: setExam,
  });
  const submit = useMutation({
    mutationFn: (answers: Record<string, string | string[]>) => submitPathExam(exam!.attemptId, answers),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['path-me', pathId] });
      void queryClient.invalidateQueries({ queryKey: ['certifications'] });
    },
  });

  const startError =
    start.error instanceof ApiError && start.error.code === 'PATH_COURSES_INCOMPLETE'
      ? 'Terminez d’abord tous les cours obligatoires du parcours.'
      : start.error
        ? start.error.message || 'Impossible de démarrer l’examen.'
        : '';

  let body: React.ReactNode;
  if (submit.data) {
    const r = submit.data;
    body = (
      <ScoreCard
        score={r.score}
        passed={r.passed}
        passingScore={r.passingScore}
        detail={`${r.correctAnswers} bonne${r.correctAnswers > 1 ? 's' : ''} réponse${r.correctAnswers > 1 ? 's' : ''} sur ${r.totalQuestions}`}
        onRetry={() => {
          submit.reset();
          setExam(null);
          start.reset();
        }}>
        {r.passed && r.certification ? (
          <View style={{ alignSelf: 'stretch', gap: Spacing.two }}>
            <Text style={[styles.certNumber, { color: theme.textSecondary }]}>
              Certificat n° {r.certification.certificate_number}
            </Text>
            <Button
              label="Voir mes certificats"
              variant="success"
              icon={<Award size={18} color="#fff" />}
              onPress={() => router.replace('/certificates')}
            />
          </View>
        ) : null}
      </ScoreCard>
    );
  } else if (exam) {
    const questions = exam.questions.map((q) => ({ ...q, text: q.questionText }));
    body = (
      <QuestionStepper
        questions={questions}
        timeLimitSeconds={exam.timeLimit * 60}
        submitting={submit.isPending}
        error={submit.error ? submit.error.message || 'Envoi impossible, réessayez.' : undefined}
        onSubmit={(answers) => submit.mutate(answerPayload(questions, answers))}
      />
    );
  } else {
    body = (
      <View style={[styles.intro, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.introIcon}>
          <Award size={34} color="#fff" />
        </View>
        <Text style={[styles.introTitle, { color: theme.text }]}>Examen final du parcours</Text>
        <Rule icon={<HelpCircle size={18} color={theme.tint} />} label="Des questions sur chaque cours du parcours" />
        <Rule
          icon={<Clock size={18} color={theme.tint} />}
          label="2 minutes par question : le temps écoulé valide vos réponses"
        />
        <Rule icon={<Target size={18} color={theme.tint} />} label="La réussite délivre votre certificat vérifiable" />
        <Text style={[styles.tip, { color: theme.textSecondary }]}>
          Installez-vous au calme avec une bonne connexion : l’examen se fait en une seule fois.
        </Text>
        {startError ? <Text style={[styles.tip, { color: theme.danger }]}>{startError}</Text> : null}
        <Button
          label="Commencer l’examen"
          variant="success"
          loading={start.isPending}
          onPress={() => start.mutate()}
          style={{ alignSelf: 'stretch' }}
        />
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: exam ? text(exam.pathTitle) : 'Examen final' }} />
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={{ padding: Spacing.three, paddingBottom: Spacing.six }}>
        {body}
      </ScrollView>
    </>
  );
}

function Rule({ icon, label }: { icon: React.ReactNode; label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.rule}>
      {icon}
      <Text style={[styles.ruleText, { color: theme.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.four, gap: Spacing.three, alignItems: 'center' },
  introIcon: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: Brand.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introTitle: { fontSize: 21, fontWeight: '900', textAlign: 'center' },
  rule: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4, alignSelf: 'stretch' },
  ruleText: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  tip: { fontSize: 13, lineHeight: 19, textAlign: 'center', fontWeight: '600' },
  certNumber: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
});
