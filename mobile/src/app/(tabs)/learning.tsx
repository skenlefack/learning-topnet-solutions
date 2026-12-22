// ============================================================================
// My courses: the learner's enrollments with their progress
// ============================================================================
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { CheckCircle2, LogIn } from 'lucide-react-native';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, EmptyState, Loading, Title } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { text } from '@/lib/content';
import { useEnrollments, type Enrollment } from '@/lib/queries';
import { useSession } from '@/lib/session';

function progressOf(e: Enrollment): number {
  if (e.status === 'completed') return 100;
  if (e.total_lessons > 0) return Math.round((e.completed_lessons / e.total_lessons) * 100);
  return Math.round(parseFloat(String(e.progress_percent ?? 0)) || 0);
}

function EnrollmentRow({ item }: { item: Enrollment }) {
  const theme = useTheme();
  const pct = progressOf(item);
  const done = item.status === 'completed';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/course/[id]', params: { id: item.slug || item.course_id } })}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.card, borderColor: theme.border, opacity: pressed ? 0.9 : 1 },
      ]}>
      <View style={styles.thumb}>
        {item.thumbnail_url ? (
          <Image source={item.thumbnail_url} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <Text numberOfLines={2} style={[styles.title, { color: theme.text }]}>
          {text(item.title)}
        </Text>
        <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
          <View style={[styles.fill, { width: `${pct}%`, backgroundColor: done ? Brand.green : Brand.blue }]} />
        </View>
        <View style={styles.metaRow}>
          {done ? <CheckCircle2 size={14} color={Brand.green} /> : null}
          <Text style={[styles.meta, { color: done ? Brand.green : theme.textSecondary }]}>
            {done ? 'Terminé' : `${pct} % · ${item.completed_lessons}/${item.total_lessons} leçons`}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function LearningScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const enrollments = useEnrollments(!!user);

  const header = (
    <View
      style={{ paddingTop: insets.top + Spacing.three, paddingHorizontal: Spacing.three, marginBottom: Spacing.three }}>
      <Title>Mes cours</Title>
    </View>
  );

  if (!user) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {header}
        <EmptyState
          title="Connectez-vous pour apprendre"
          message="Retrouvez vos cours, votre progression et vos certificats."
          action={
            <Button
              label="Se connecter"
              icon={<LogIn size={18} color="#fff" />}
              onPress={() => router.push('/login')}
            />
          }
        />
      </View>
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: theme.background }}
      data={enrollments.data ?? []}
      keyExtractor={(e) => e.id}
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: Spacing.three }}>
          <EnrollmentRow item={item} />
        </View>
      )}
      ItemSeparatorComponent={() => <View style={{ height: Spacing.two + 4 }} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        enrollments.isPending ? (
          <Loading />
        ) : (
          <EmptyState
            title="Aucun cours pour l'instant"
            message="Commencez par un cours gratuit : il apparaîtra ici avec votre progression."
            action={<Button label="Explorer les cours" onPress={() => router.push('/explore')} />}
          />
        )
      }
      refreshControl={
        <RefreshControl
          refreshing={enrollments.isRefetching}
          onRefresh={() => void enrollments.refetch()}
          tintColor={theme.tint}
        />
      }
      contentContainerStyle={{ paddingBottom: Spacing.six }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two + 4 },
  thumb: { width: 84, height: 84, borderRadius: 12, overflow: 'hidden', backgroundColor: Brand.night },
  title: { fontSize: 15, fontWeight: '800', lineHeight: 20 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontSize: 12, fontWeight: '700' },
});
