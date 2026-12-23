// ============================================================================
// Path detail: what the path leads to and its courses in order; for the
// signed-in learner: follow the path, progress per course, final exam and
// certificate (same rules as the website)
// ============================================================================
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Award, BookOpen, CheckCircle2, Clock, Flag, Lock } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { CourseCard } from '@/components/cards';
import { Icon } from '@/components/icon';
import { Button, EmptyState, Loading } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hours, pathTheme, plain, text } from '@/lib/content';
import { useEnrollPath, usePathMe, type PathMe } from '@/lib/learning';
import { usePath } from '@/lib/queries';
import { useSession } from '@/lib/session';

export default function PathScreen() {
  const theme = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const path = usePath(slug);
  const { user } = useSession();
  const me = usePathMe(path.data?.id, !!user);

  if (path.isPending) return <Loading />;
  if (!path.data) return <EmptyState title="Parcours introuvable" />;

  const p = path.data;
  const colors = pathTheme(p.slug);
  const h = hours(p.estimated_hours);
  const courses = [...(p.courses ?? [])].sort((a, b) => a.sort_order - b.sort_order);

  return (
    <>
      <Stack.Screen options={{ title: '', headerTransparent: true, headerTintColor: '#fff' }} />
      <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={{ paddingBottom: Spacing.six }}>
        <LinearGradient
          colors={[colors.from, colors.to]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}>
          <View style={styles.heroIcon}>
            <Icon name={colors.icon} size={30} color="#fff" />
          </View>
          <Text style={styles.title}>{text(p.title)}</Text>
          <View style={styles.heroMeta}>
            <Meta icon={<BookOpen size={15} color="#fff" />} label={`${courses.length} cours`} />
            {h > 0 ? <Meta icon={<Clock size={15} color="#fff" />} label={`${h} h`} /> : null}
            <Meta icon={<Award size={15} color="#fff" />} label="Certificat" />
          </View>
        </LinearGradient>

        <View style={{ padding: Spacing.three, gap: Spacing.three }}>
          {text(p.description) ? (
            <Text style={[styles.body, { color: theme.text }]}>{plain(text(p.description))}</Text>
          ) : null}
          <View style={[styles.exam, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Award size={20} color={colors.from} />
            <Text style={[styles.examText, { color: theme.text }]}>
              Validez les cours, puis l’examen final (score minimum {p.passing_score || 70} %) pour obtenir votre
              certificat vérifiable.
            </Text>
          </View>
          <PathStatus pathId={p.id} me={me.data} signedIn={!!user} />
          <Text style={[styles.section, { color: theme.text }]}>Les cours du parcours</Text>
          {courses.map((c, i) => (
            <View key={c.id} style={{ gap: Spacing.one }}>
              <Text style={[styles.step, { color: theme.textSecondary }]}>
                ÉTAPE {i + 1}
                {c.is_required ? '' : ' · AU CHOIX'}
              </Text>
              <CourseCard course={c} />
              {me.data?.enrolled ? <CourseState state={me.data.courses.find((x) => x.courseId === c.id)} /> : null}
            </View>
          ))}
        </View>
      </ScrollView>
    </>
  );
}

/** Follow the path, then progress → final exam → certificate */
function PathStatus({ pathId, me, signedIn }: { pathId: string; me?: PathMe; signedIn: boolean }) {
  const theme = useTheme();
  const enroll = useEnrollPath(pathId);

  if (!signedIn) {
    return <Button label="Se connecter pour suivre ce parcours" onPress={() => router.push('/login')} />;
  }
  if (!me) return null;
  if (!me.enrolled) {
    return (
      <Button
        label="Suivre ce parcours"
        variant="success"
        icon={<Flag size={18} color="#fff" />}
        loading={enroll.isPending}
        onPress={() => enroll.mutate()}
      />
    );
  }

  const pct = me.totalRequired ? Math.round((me.completedRequired / me.totalRequired) * 100) : 0;
  return (
    <View style={[styles.status, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.statusHead}>
        <Text style={[styles.statusTitle, { color: theme.text }]}>Votre progression</Text>
        <Text style={[styles.statusValue, { color: theme.tint }]}>
          {me.completedRequired} / {me.totalRequired} cours
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
      {me.certification ? (
        <Button
          label="Certificat obtenu"
          variant="success"
          icon={<Award size={18} color="#fff" />}
          onPress={() => router.push('/certificates')}
        />
      ) : me.examUnlocked ? (
        <Button
          label="Passer l’examen final"
          icon={<Award size={18} color="#fff" />}
          onPress={() => router.push({ pathname: '/exam/[pathId]', params: { pathId } })}
        />
      ) : (
        <View style={styles.lockRow}>
          <Lock size={15} color={theme.textSecondary} />
          <Text style={[styles.lockText, { color: theme.textSecondary }]}>
            L’examen final s’ouvre quand tous les cours obligatoires sont terminés.
          </Text>
        </View>
      )}
    </View>
  );
}

function CourseState({ state }: { state?: PathMe['courses'][number] }) {
  const theme = useTheme();
  if (!state?.status) {
    return <Text style={[styles.courseState, { color: theme.textMuted }]}>Pas encore commencé</Text>;
  }
  if (state.status === 'completed') {
    return (
      <View style={styles.lockRow}>
        <CheckCircle2 size={14} color={Brand.green} />
        <Text style={[styles.courseState, { color: Brand.green }]}>Terminé</Text>
      </View>
    );
  }
  return (
    <Text style={[styles.courseState, { color: theme.tint }]}>En cours · {Math.round(state.progress ?? 0)} %</Text>
  );
}

function Meta({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <View style={styles.metaChip}>
      {icon}
      <Text style={styles.metaText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: 110, paddingHorizontal: Spacing.three, paddingBottom: Spacing.four, gap: Spacing.three },
  heroIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#fff', fontSize: 26, fontWeight: '900', lineHeight: 32 },
  heroMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  metaText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  body: { fontSize: 15, lineHeight: 23 },
  exam: {
    flexDirection: 'row',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
    alignItems: 'center',
  },
  examText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  section: { fontSize: 20, fontWeight: '900', marginTop: Spacing.two },
  step: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  status: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.two + 4 },
  statusHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusTitle: { fontSize: 15, fontWeight: '800' },
  statusValue: { fontSize: 14, fontWeight: '800' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: Brand.green },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lockText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  courseState: { fontSize: 12, fontWeight: '700' },
});
