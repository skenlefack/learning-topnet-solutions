// ============================================================================
// Course detail: cover, key facts, program and the learner's access
// Paid courses not owned: no price and no purchase link (Google Play / App
// Store rules for digital content); they are bought on the website.
// ============================================================================
import { useMutation } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  HelpCircle,
  Layers,
  Lock,
  PlayCircle,
  Wrench,
} from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OfflineCard } from '@/components/offline-card';
import { Button, Chip, EmptyState, Loading } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiError } from '@/lib/api';
import { hours, LEVEL_LABELS, plain, text } from '@/lib/content';
import { useCompletedLessons, useCourseOutline, type LessonType, type OutlineModule } from '@/lib/learning';
import { queryClient, useCourse, useEnrollments } from '@/lib/queries';
import { useSession } from '@/lib/session';

export default function CourseScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const course = useCourse(id);
  const enrollments = useEnrollments(!!user);
  const enrollment = enrollments.data?.find((e) => e.course_id === course.data?.id);
  const outline = useCourseOutline(course.data?.id, !!enrollment);
  const completed = useCompletedLessons(enrollment?.id);

  const enroll = useMutation({
    mutationFn: (courseId: string) => api('/learning/enrollments', { method: 'POST', body: { courseId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['enrollments'] }),
  });

  if (course.isPending) return <Loading />;
  if (!course.data) return <EmptyState title="Cours introuvable" message="Ce cours n'est plus disponible." />;

  const c = course.data;
  const h = hours(c.estimated_hours);
  const lessons = c.modules.reduce((n, m) => n + (m.lesson_count || 0), 0);
  const description = plain(text(c.description));

  let access: React.ReactNode;
  if (!user) {
    access = <Button label="Se connecter pour commencer" onPress={() => router.push('/login')} />;
  } else if (enrollment) {
    const all = (outline.data ?? []).flatMap((m) => m.lessons ?? []);
    const doneCount = all.filter((l) => completed.data?.has(l.id)).length;
    const nextLesson = all.find((l) => !completed.data?.has(l.id)) ?? all[0];
    const pct = all.length ? Math.round((doneCount / all.length) * 100) : 0;
    access = (
      <View style={[styles.progressCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.progressHead}>
          <Text style={[styles.progressLabel, { color: theme.text }]}>
            {enrollment.status === 'completed' ? 'Cours terminé : bravo !' : 'Votre progression'}
          </Text>
          <Text style={[styles.progressValue, { color: pct === 100 ? Brand.green : theme.tint }]}>{pct} %</Text>
        </View>
        <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
          <View style={[styles.fill, { width: `${pct}%`, backgroundColor: pct === 100 ? Brand.green : Brand.blue }]} />
        </View>
        <Text style={[styles.moduleMeta, { color: theme.textSecondary }]}>
          {doneCount} / {all.length} leçons terminées
        </Text>
        {nextLesson ? (
          <Button
            label={doneCount === 0 ? 'Commencer le cours' : pct === 100 ? 'Revoir le cours' : 'Continuer'}
            variant={doneCount === 0 ? 'success' : 'primary'}
            icon={<PlayCircle size={18} color="#fff" />}
            onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: nextLesson.id } })}
          />
        ) : outline.isPending ? (
          <Loading />
        ) : null}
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
          {enrollment ? <OfflineCard course={c} enrollmentId={enrollment.id} /> : null}

          {description ? <Text style={[styles.body, { color: theme.text }]}>{description}</Text> : null}

          <View style={{ gap: Spacing.two }}>
            <Text style={[styles.section, { color: theme.text }]}>Programme</Text>
            {enrollment && outline.data
              ? outline.data.map((m, i) => <ModuleLessons key={m.id} module={m} index={i} completed={completed.data} />)
              : c.modules.map((m, i) => (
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

const LESSON_ICONS: Record<LessonType, typeof FileText> = {
  video: PlayCircle,
  replay: PlayCircle,
  text: FileText,
  quiz: HelpCircle,
  practical: Wrench,
};

/** A module of an enrolled course: its lessons, ticked once completed */
function ModuleLessons({
  module: m,
  index,
  completed,
}: {
  module: OutlineModule;
  index: number;
  completed?: Set<string>;
}) {
  const theme = useTheme();
  const lessons = m.lessons ?? [];
  const done = lessons.filter((l) => completed?.has(l.id)).length;
  return (
    <View style={[styles.moduleCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.moduleHead}>
        <View
          style={[
            styles.moduleIndex,
            done === lessons.length && lessons.length > 0 && { backgroundColor: Brand.green },
          ]}>
          <Text style={styles.moduleIndexText}>{index + 1}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.moduleTitle, { color: theme.text }]}>{text(m.title)}</Text>
          <Text style={[styles.moduleMeta, { color: theme.textSecondary }]}>
            {done} / {lessons.length} leçon{lessons.length > 1 ? 's' : ''}
          </Text>
        </View>
      </View>
      {lessons.map((l) => {
        const isDone = !!completed?.has(l.id);
        const TypeIcon = LESSON_ICONS[l.type] ?? FileText;
        return (
          <Pressable
            key={l.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: l.id } })}
            style={({ pressed }) => [styles.lesson, { borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}>
            {isDone ? <CheckCircle2 size={20} color={Brand.green} /> : <Circle size={20} color={theme.textMuted} />}
            <Text style={[styles.lessonTitle, { color: theme.text }]} numberOfLines={2}>
              {text(l.title)}
            </Text>
            <TypeIcon size={16} color={theme.textSecondary} />
          </Pressable>
        );
      })}
    </View>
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
  moduleCard: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  moduleHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three },
  lesson: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 4,
    borderTopWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    minHeight: 48,
  },
  lessonTitle: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  progressCard: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.two + 4 },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { fontSize: 15, fontWeight: '800' },
  progressValue: { fontSize: 18, fontWeight: '900' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
