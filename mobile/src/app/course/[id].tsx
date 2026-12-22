// ============================================================================
// Course detail: cover, key facts, program and the learner's access
// Paid courses not owned: no price and no purchase link (Google Play / App
// Store rules for digital content); they are bought on the website.
// ============================================================================
import { useMutation } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { BookOpen, CheckCircle2, Clock, Layers, Lock, PlayCircle } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, EmptyState, Loading } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiError } from '@/lib/api';
import { hours, LEVEL_LABELS, plain, text } from '@/lib/content';
import { queryClient, useCourse, useEnrollments } from '@/lib/queries';
import { useSession } from '@/lib/session';

export default function CourseScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const course = useCourse(id);
  const enrollments = useEnrollments(!!user);

  const enroll = useMutation({
    mutationFn: (courseId: string) => api('/learning/enrollments', { method: 'POST', body: { courseId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['enrollments'] }),
  });

  if (course.isPending) return <Loading />;
  if (!course.data) return <EmptyState title="Cours introuvable" message="Ce cours n'est plus disponible." />;

  const c = course.data;
  const enrollment = enrollments.data?.find((e) => e.course_id === c.id);
  const h = hours(c.estimated_hours);
  const lessons = c.modules.reduce((n, m) => n + (m.lesson_count || 0), 0);
  const description = plain(text(c.description));

  let access: React.ReactNode;
  if (!user) {
    access = <Button label="Se connecter pour commencer" onPress={() => router.push('/login')} />;
  } else if (enrollment) {
    access = (
      <View style={[styles.notice, { backgroundColor: `${Brand.green}14` }]}>
        <CheckCircle2 size={20} color={Brand.green} />
        <Text style={[styles.noticeText, { color: theme.text }]}>
          {enrollment.status === 'completed'
            ? 'Cours terminé : bravo !'
            : 'Ce cours est dans votre espace. Retrouvez-le dans « Mes cours ».'}
        </Text>
      </View>
    );
  } else if (!c.is_paid) {
    access = (
      <>
        <Button
          label="Commencer gratuitement"
          variant="success"
          icon={<PlayCircle size={18} color="#fff" />}
          loading={enroll.isPending}
          onPress={() => enroll.mutate(c.id)}
        />
        {enroll.error ? (
          <Text style={{ color: theme.danger, fontWeight: '600' }}>
            {enroll.error instanceof ApiError ? enroll.error.message : 'Inscription impossible.'}
          </Text>
        ) : null}
      </>
    );
  } else {
    access = (
      <View style={[styles.notice, { backgroundColor: theme.backgroundElement }]}>
        <Lock size={20} color={theme.textSecondary} />
        <Text style={[styles.noticeText, { color: theme.textSecondary }]}>
          Ce cours premium n’est pas encore dans votre espace.
        </Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={{ paddingBottom: Spacing.six }}>
        <View style={styles.cover}>
          {c.thumbnail_url ? (
            <Image source={c.thumbnail_url} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          ) : (
            <LinearGradient colors={[Brand.blue, Brand.night]} style={StyleSheet.absoluteFill} />
          )}
        </View>

        <View style={{ padding: Spacing.three, gap: Spacing.four }}>
          <View style={{ gap: Spacing.two }}>
            <View style={{ flexDirection: 'row', gap: Spacing.two }}>
              <Chip label={c.is_paid ? 'Premium' : 'Gratuit'} color={c.is_paid ? theme.tint : Brand.green} />
              {c.level ? <Chip label={LEVEL_LABELS[c.level] ?? c.level} /> : null}
            </View>
            <Text style={[styles.title, { color: theme.text }]}>{text(c.title)}</Text>
          </View>
          <View style={[styles.facts, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Fact icon={<Layers size={18} color={Brand.blue} />} value={String(c.modules.length)} label="modules" />
            <Fact icon={<BookOpen size={18} color={Brand.blue} />} value={String(lessons)} label="leçons" />
            {h > 0 ? (
              <Fact icon={<Clock size={18} color={Brand.blue} />} value={`${h} h`} label="de formation" />
            ) : null}
          </View>

          <View style={{ gap: Spacing.two }}>{access}</View>

          {description ? <Text style={[styles.body, { color: theme.text }]}>{description}</Text> : null}

          <View style={{ gap: Spacing.two }}>
            <Text style={[styles.section, { color: theme.text }]}>Programme</Text>
            {c.modules.map((m, i) => (
              <View key={m.id} style={[styles.module, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={styles.moduleIndex}>
                  <Text style={styles.moduleIndexText}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.moduleTitle, { color: theme.text }]}>{text(m.title)}</Text>
                  <Text style={[styles.moduleMeta, { color: theme.textSecondary }]}>
                    {m.lesson_count} leçon{m.lesson_count > 1 ? 's' : ''}
                    {m.estimated_minutes ? ` · ${Math.round(m.estimated_minutes)} min` : ''}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </>
  );
}

function Fact({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.fact}>
      {icon}
      <Text style={[styles.factValue, { color: theme.text }]}>{value}</Text>
      <Text style={[styles.factLabel, { color: theme.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { aspectRatio: 16 / 9, backgroundColor: Brand.night },
  title: { fontSize: 23, fontWeight: '900', lineHeight: 29 },
  facts: { flexDirection: 'row', borderWidth: 1, borderRadius: Radius.md, paddingVertical: Spacing.three },
  fact: { flex: 1, alignItems: 'center', gap: 2 },
  factValue: { fontSize: 18, fontWeight: '900', marginTop: 4 },
  factLabel: { fontSize: 12, fontWeight: '600' },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 4,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },
  noticeText: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  body: { fontSize: 15, lineHeight: 23 },
  section: { fontSize: 20, fontWeight: '900', marginBottom: Spacing.one },
  module: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },
  moduleIndex: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Brand.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleIndexText: { color: '#fff', fontWeight: '900' },
  moduleTitle: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  moduleMeta: { fontSize: 12, fontWeight: '600', marginTop: 2 },
});
