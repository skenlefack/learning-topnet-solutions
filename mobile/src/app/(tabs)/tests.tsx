// ============================================================================
// Skills level tests: job tracks and certification mock exams, the test in
// progress to resume, and the learner's past results
// ============================================================================
import { router, useFocusEffect } from 'expo-router';
import { Award, Briefcase, ChevronRight, Clock, History, PlayCircle, Search } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Body, Button, EmptyState, Loading, SectionHeader, Title } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { text } from '@/lib/content';
import { secondsLeft, useSavedTest, useSkillTracks, type SkillTrack } from '@/lib/skills';
import { useSession } from '@/lib/session';

export default function TestsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const tracks = useSkillTracks();
  const saved = useSavedTest();
  const [search, setSearch] = useState('');

  // Back from a test: the card "test in progress" follows
  const { refetch } = saved;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const { jobs, certs } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const match = (t: SkillTrack) =>
      !q || [text(t.name), t.code, t.vendor ?? '', t.exam_code ?? ''].some((s) => s.toLowerCase().includes(q));
    const list = (tracks.data ?? []).filter(match);
    return { jobs: list.filter((t) => t.kind === 'track'), certs: list.filter((t) => t.kind === 'cert') };
  }, [tracks.data, search]);

  const inProgress = user ? saved.data : null;
  const left = inProgress ? secondsLeft(inProgress) : 0;

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: insets.top + Spacing.three, paddingBottom: Spacing.six, gap: Spacing.four }}
      refreshControl={
        <RefreshControl
          refreshing={tracks.isRefetching}
          onRefresh={() => void tracks.refetch()}
          tintColor={theme.tint}
        />
      }>
      <View style={{ paddingHorizontal: Spacing.three, gap: Spacing.two }}>
        <Title>Tests de niveau</Title>
        <Body muted>
          Évaluez-vous sur un métier ou une certification : vous obtenez votre niveau domaine par domaine et un plan de
          formation sur mesure.
        </Body>
      </View>

      {inProgress ? (
        <View style={[styles.resume, { backgroundColor: theme.card, borderColor: Brand.orange }]}>
          <Text style={[styles.resumeEyebrow, { color: Brand.orange }]}>TEST EN COURS</Text>
          <Text style={[styles.resumeTitle, { color: theme.text }]}>{text(inProgress.trackName)}</Text>
          <View style={styles.row}>
            <Clock size={15} color={theme.textSecondary} />
            <Text style={[styles.meta, { color: theme.textSecondary }]}>
              {left > 0
                ? `${Math.ceil(left / 60)} min restantes · ${Object.keys(inProgress.answers ?? {}).length}/${inProgress.questionCount} réponses`
                : 'Temps écoulé : vos réponses sont prêtes à être envoyées'}
            </Text>
          </View>
          <Button
            label={left > 0 ? 'Reprendre le test' : 'Envoyer mes réponses'}
            icon={<PlayCircle size={18} color="#fff" />}
            onPress={() => router.push('/skill-test')}
          />
        </View>
      ) : null}

      {user ? (
        <Pressable
          onPress={() => router.push('/skills/history')}
          style={({ pressed }) => [
            styles.history,
            { backgroundColor: pressed ? theme.backgroundElement : theme.card, borderColor: theme.border },
          ]}>
          <History size={20} color={theme.tint} />
          <Text style={[styles.historyText, { color: theme.text }]}>Mes résultats et plans de formation</Text>
          <ChevronRight size={18} color={theme.textMuted} />
        </Pressable>
      ) : null}

      <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Search size={18} color={theme.textSecondary} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Métier, certification, éditeur…"
          placeholderTextColor={theme.textMuted}
          style={[styles.searchInput, { color: theme.text }]}
          returnKeyType="search"
          accessibilityLabel="Rechercher un test"
        />
      </View>

      {tracks.isPending ? (
        <Loading />
      ) : tracks.error ? (
        <EmptyState
          title="Tests indisponibles"
          message={tracks.error.message}
          action={<Button label="Réessayer" onPress={() => void tracks.refetch()} />}
        />
      ) : (
        <>
          {jobs.length ? (
            <View>
              <SectionHeader eyebrow="Métiers" title="Évaluer mes compétences" />
              <View style={styles.list}>
                {jobs.map((t) => (
                  <TrackRow key={t.code} track={t} />
                ))}
              </View>
            </View>
          ) : null}
          {certs.length ? (
            <View>
              <SectionHeader eyebrow="Certifications" title="Examens blancs" />
              <View style={styles.list}>
                {certs.map((t) => (
                  <TrackRow key={t.code} track={t} />
                ))}
              </View>
            </View>
          ) : null}
          {!jobs.length && !certs.length ? (
            <EmptyState title="Aucun test trouvé" message="Essayez un autre mot : réseau, cloud, CCNA…" />
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

function TrackRow({ track }: { track: SkillTrack }) {
  const theme = useTheme();
  const cert = track.kind === 'cert';
  const IconCmp = cert ? Award : Briefcase;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/skills/[code]', params: { code: track.code } })}
      style={({ pressed }) => [
        styles.track,
        { backgroundColor: pressed ? theme.backgroundElement : theme.card, borderColor: theme.border },
      ]}>
      <View style={[styles.trackIcon, { backgroundColor: cert ? `${Brand.gold}22` : `${Brand.blue}14` }]}>
        <IconCmp size={20} color={cert ? Brand.gold : theme.tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.trackName, { color: theme.text }]} numberOfLines={2}>
          {text(track.name)}
        </Text>
        <Text style={[styles.meta, { color: theme.textSecondary }]}>
          {cert ? [track.vendor, track.exam_code].filter(Boolean).join(' · ') || 'Certification' : 'Métier'}
          {track.domains ? ` · ${Object.keys(track.domains).length} domaines` : ''}
        </Text>
      </View>
      <ChevronRight size={18} color={theme.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  resume: {
    marginHorizontal: Spacing.three,
    borderWidth: 2,
    borderRadius: Radius.md,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  resumeEyebrow: { fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },
  resumeTitle: { fontSize: 17, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: Spacing.one },
  meta: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  history: {
    marginHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    minHeight: 54,
  },
  historyText: { flex: 1, fontSize: 15, fontWeight: '700' },
  search: {
    marginHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.sm + 4,
    paddingHorizontal: Spacing.three,
    minHeight: 48,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: Spacing.two },
  list: { paddingHorizontal: Spacing.three, gap: Spacing.two },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },
  trackIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  trackName: { fontSize: 15, fontWeight: '800', lineHeight: 20 },
});
