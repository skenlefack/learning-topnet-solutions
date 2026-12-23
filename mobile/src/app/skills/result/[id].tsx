// ============================================================================
// Result of a skills test: score and level, scores by domain, the verifiable
// attestation of a full test, then the orientation advisor's training plan
// ============================================================================
import * as WebBrowser from 'expo-web-browser';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Award, Clock, ExternalLink, Eye, Lock, Shield } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { OrientationAdvisor } from '@/components/advisor';
import { Button, EmptyState, Loading } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SITE_URL } from '@/lib/api';
import { text } from '@/lib/content';
import { pctOf, useSkillResult } from '@/lib/skills';

function colorFor(pct: number) {
  return pct >= 85 ? '#10B981' : pct >= 68 ? '#3B82F6' : pct >= 50 ? '#F59E0B' : pct >= 30 ? '#F97316' : '#EF4444';
}

function ScoreRing({ pct }: { pct: number }) {
  const theme = useTheme();
  const r = 54;
  const c = 2 * Math.PI * r;
  return (
    <View style={styles.ring}>
      <Svg width={140} height={140} viewBox="0 0 120 120" style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={60} cy={60} r={r} fill="none" stroke={theme.border} strokeWidth={9} />
        <Circle
          cx={60}
          cy={60}
          r={r}
          fill="none"
          stroke={colorFor(pct)}
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={[styles.ringPct, { color: theme.text }]}>{pct} %</Text>
      </View>
    </View>
  );
}

export default function SkillResultScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const result = useSkillResult(id);

  if (result.isPending) return <Loading />;
  if (!result.data) {
    return (
      <EmptyState
        title="Résultat indisponible"
        message={result.error?.message}
        action={<Button label="Réessayer" onPress={() => void result.refetch()} />}
      />
    );
  }

  const r = result.data;
  const pct = pctOf(r.score);
  const readiness = r.readiness == null ? null : pctOf(r.readiness);
  const domains = Object.entries(r.domains ?? {}).sort(([, a], [, b]) => a.pct - b.pct);
  const correct = domains.reduce((n, [, d]) => n + (d.correct ?? 0), 0);
  const total = domains.reduce((n, [, d]) => n + (d.total ?? 0), 0);

  return (
    <>
      <Stack.Screen options={{ title: 'Résultat' }} />
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={{ padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six }}>
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, alignItems: 'center' }]}>
          <Text style={[styles.title, { color: theme.text }]}>{text(r.trackName)}</Text>
          {r.submittedAt ? (
            <Text style={[styles.meta, { color: theme.textSecondary }]}>
              {new Date(r.submittedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
            </Text>
          ) : null}
          <ScoreRing pct={pct} />
          {r.skillLevel ? (
            <View style={[styles.level, { backgroundColor: `${colorFor(pct)}22` }]}>
              <Text style={[styles.levelText, { color: colorFor(pct) }]}>{r.skillLevel}</Text>
            </View>
          ) : null}
          {readiness != null ? (
            <View style={styles.row}>
              <Shield size={15} color={theme.textSecondary} />
              <Text style={[styles.meta, { color: theme.textSecondary }]}>Indice de préparation : {readiness} %</Text>
            </View>
          ) : null}
          <View style={styles.stats}>
            {total ? <Stat value={`${correct}/${total}`} label="bonnes réponses" /> : null}
            {r.timeTakenSeconds ? (
              <Stat value={`${Math.max(1, Math.round(r.timeTakenSeconds / 60))} min`} label="durée" icon={Clock} />
            ) : null}
          </View>
        </View>

        {domains.length ? (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.section, { color: theme.text }]}>Bilan par domaine</Text>
            {domains.map(([code, d]) => (
              <View key={code} style={{ gap: 6 }}>
                <View style={styles.row}>
                  <Text style={[styles.domain, { color: theme.text }]} numberOfLines={2}>
                    {r.trackDomains?.[code] ?? code}
                  </Text>
                  <Text style={[styles.domainPct, { color: theme.text }]}>
                    {pctOf(d.pct)} %{' '}
                    <Text style={{ color: theme.textMuted, fontWeight: '600' }}>
                      ({d.correct}/{d.total})
                    </Text>
                  </Text>
                </View>
                <View style={[styles.bar, { backgroundColor: theme.backgroundElement }]}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${pctOf(d.pct)}%`,
                        backgroundColor:
                          d.pct >= 80 ? '#10B981' : d.pct >= 60 ? '#3B82F6' : d.pct >= 40 ? '#F59E0B' : '#EF4444',
                      },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {r.certCode ? (
          <View style={[styles.cert, { borderColor: '#10B98155', backgroundColor: '#10B98114' }]}>
            <Award size={24} color="#059669" />
            <View style={{ flex: 1 }}>
              <Text style={[styles.section, { color: '#059669', fontSize: 15 }]}>Attestation vérifiable</Text>
              <Text style={[styles.code, { color: theme.text }]}>{r.certCode}</Text>
            </View>
            <Button
              label="Vérifier"
              variant="ghost"
              icon={<ExternalLink size={16} color={theme.tint} />}
              onPress={() => void WebBrowser.openBrowserAsync(`${SITE_URL}/verify/${r.certCode}`)}
            />
          </View>
        ) : null}

        {!r.unlocked ? (
          <View style={[styles.cert, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
            <Lock size={22} color={theme.textSecondary} />
            <Text style={[styles.meta, { color: theme.textSecondary, flex: 1, lineHeight: 19 }]}>
              Test gratuit : votre niveau et votre plan de formation sont ci-dessous. Le bilan détaillé avec les
              corrections et l’attestation vérifiable sont réservés au test complet.
            </Text>
          </View>
        ) : null}

        <OrientationAdvisor attemptId={r.id} />

        <View style={styles.actions}>
          <Button label="Autres tests" variant="ghost" onPress={() => router.replace('/tests')} style={{ flex: 1 }} />
          <Button label="Mes résultats" onPress={() => router.replace('/skills/history')} style={{ flex: 1 }} />
        </View>
      </ScrollView>
    </>
  );
}

function Stat({ value, label, icon: IconCmp }: { value: string; label: string; icon?: typeof Eye }) {
  const theme = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.row}>
        {IconCmp ? <IconCmp size={15} color={theme.text} /> : null}
        <Text style={[styles.statValue, { color: theme.text }]}>{value}</Text>
      </View>
      <Text style={[styles.meta, { color: theme.textSecondary, fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.three },
  title: { fontSize: 19, fontWeight: '900', textAlign: 'center', lineHeight: 25 },
  meta: { fontSize: 13, fontWeight: '600' },
  ring: { width: 140, height: 140, alignItems: 'center', justifyContent: 'center' },
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 30, fontWeight: '900' },
  level: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: Radius.pill },
  levelText: { fontSize: 14, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stats: { flexDirection: 'row', gap: Spacing.two, alignSelf: 'stretch' },
  stat: { flex: 1, alignItems: 'center', borderRadius: Radius.sm, paddingVertical: Spacing.two, gap: 2 },
  statValue: { fontSize: 18, fontWeight: '900' },
  section: { fontSize: 17, fontWeight: '800' },
  domain: { flex: 1, fontSize: 14, fontWeight: '600' },
  domainPct: { fontSize: 14, fontWeight: '800' },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  cert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },
  code: { fontSize: 15, fontWeight: '800', fontFamily: 'monospace' },
  actions: { flexDirection: 'row', gap: Spacing.two },
});
