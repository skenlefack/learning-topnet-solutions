// ============================================================================
// My certificates: download the PDF, share the public verification link
// ============================================================================
import { router } from 'expo-router';
import { Award, Download, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, RefreshControl, Share, StyleSheet, Text, View } from 'react-native';

import { Button, EmptyState, Loading } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { authHeaders, SITE_URL } from '@/lib/api';
import { text } from '@/lib/content';
import { openDocument } from '@/lib/files';
import { useCertifications, type Certification } from '@/lib/learning';
import { useSession } from '@/lib/session';

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}

function CertificateCard({ cert }: { cert: Certification }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const revoked = cert.status === 'revoked';
  const verifyUrl = `${SITE_URL}/verify/${encodeURIComponent(cert.certificate_number)}`;

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      await openDocument(
        `${SITE_URL}/api/assessment/certifications/download/${encodeURIComponent(cert.certificate_number)}`,
        { name: `${cert.certificate_number}.pdf`, headers: await authHeaders() },
      );
    } catch {
      setError('Téléchargement impossible pour le moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.head}>
        <View style={[styles.icon, revoked && { backgroundColor: theme.textMuted }]}>
          <Award size={26} color="#fff" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.title, { color: theme.text }]}>{text(cert.course_title) || 'Certificat'}</Text>
          <Text style={[styles.meta, { color: theme.textSecondary }]}>N° {cert.certificate_number}</Text>
          <Text style={[styles.meta, { color: revoked ? theme.danger : theme.textSecondary }]}>
            {revoked ? 'Révoqué' : `Délivré le ${formatDate(cert.issued_at)}`}
          </Text>
        </View>
      </View>
      {!revoked ? (
        <View style={styles.actions}>
          {cert.pdf_url ? (
            <Button
              label="PDF"
              icon={<Download size={18} color="#fff" />}
              loading={busy}
              onPress={() => void download()}
              style={{ flex: 1 }}
            />
          ) : null}
          <Button
            label="Partager"
            variant="ghost"
            icon={<Share2 size={18} color={theme.tint} />}
            onPress={() =>
              void Share.share({
                message: `Mon certificat Topnet Solutions Academy : ${text(cert.course_title)}\n${verifyUrl}`,
              })
            }
            style={{ flex: 1 }}
          />
        </View>
      ) : null}
      {error ? <Text style={[styles.meta, { color: theme.danger }]}>{error}</Text> : null}
    </View>
  );
}

export default function CertificatesScreen() {
  const theme = useTheme();
  const { user } = useSession();
  const certs = useCertifications(!!user);

  if (!user) {
    return (
      <EmptyState
        title="Connectez-vous"
        message="Vos certificats apparaissent ici."
        action={<Button label="Se connecter" onPress={() => router.push('/login')} />}
      />
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ padding: Spacing.three, gap: Spacing.three, flexGrow: 1 }}
      data={certs.data ?? []}
      keyExtractor={(c) => c.id}
      renderItem={({ item }) => <CertificateCard cert={item} />}
      ListEmptyComponent={
        certs.isPending ? (
          <Loading />
        ) : (
          <EmptyState
            title="Pas encore de certificat"
            message="Terminez un parcours et réussissez son examen final pour obtenir votre premier certificat vérifiable."
          />
        )
      }
      refreshControl={
        <RefreshControl refreshing={certs.isRefetching} onRefresh={() => void certs.refetch()} tintColor={theme.tint} />
      }
    />
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.three },
  head: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: Brand.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 16, fontWeight: '800', lineHeight: 21 },
  meta: { fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: Spacing.two },
});
