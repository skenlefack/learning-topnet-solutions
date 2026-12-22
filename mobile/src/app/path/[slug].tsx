// ============================================================================
// Path detail: what the path leads to and its courses in order
// ============================================================================
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Award, BookOpen, Clock } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { CourseCard } from '@/components/cards';
import { Icon } from '@/components/icon';
import { EmptyState, Loading } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hours, pathTheme, plain, text } from '@/lib/content';
import { usePath } from '@/lib/queries';

export default function PathScreen() {
  const theme = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const path = usePath(slug);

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
          {p.passing_score ? (
            <View style={[styles.exam, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Award size={20} color={colors.from} />
              <Text style={[styles.examText, { color: theme.text }]}>
                Validez les cours, puis l’examen final (score minimum {p.passing_score} %) pour obtenir votre certificat
                vérifiable.
              </Text>
            </View>
          ) : null}
          <Text style={[styles.section, { color: theme.text }]}>Les cours du parcours</Text>
          {courses.map((c, i) => (
            <View key={c.id} style={{ gap: Spacing.one }}>
              <Text style={[styles.step, { color: theme.textSecondary }]}>
                ÉTAPE {i + 1}
                {c.is_required ? '' : ' · AU CHOIX'}
              </Text>
              <CourseCard course={c} />
            </View>
          ))}
        </View>
      </ScrollView>
    </>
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
});
