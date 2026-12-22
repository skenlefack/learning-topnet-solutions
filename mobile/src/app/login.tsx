// ============================================================================
// Sign in / create an account / forgotten password (modal)
// The reset link sent by email opens the website, as for web users.
// ============================================================================
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiError } from '@/lib/api';
import { queryClient } from '@/lib/queries';
import { useSession } from '@/lib/session';

type Mode = 'login' | 'register' | 'forgot';

const MESSAGES: Record<string, string> = {
  'Invalid credentials': 'Email ou mot de passe incorrect.',
  'Account disabled': 'Ce compte est désactivé. Contactez le support.',
};

export default function LoginScreen() {
  const theme = useTheme();
  const { signIn, register } = useSession();
  const [mode, setMode] = useState<Mode>('login');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const field = [styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }];

  const submit = async () => {
    setError(null);
    setNotice(null);
    if (!email.includes('@')) return setError('Saisissez une adresse email valide.');
    if (mode !== 'forgot' && password.length < (mode === 'register' ? 8 : 1)) {
      return setError(
        mode === 'register' ? 'Le mot de passe doit contenir au moins 8 caractères.' : 'Saisissez votre mot de passe.',
      );
    }
    if (mode === 'register' && (!firstName.trim() || !lastName.trim()))
      return setError('Saisissez votre prénom et votre nom.');

    setBusy(true);
    try {
      if (mode === 'forgot') {
        await api('/learning/auth/forgot-password', { method: 'POST', body: { email: email.trim() }, auth: false });
        setNotice('Si un compte existe pour cette adresse, un email de réinitialisation vient de vous être envoyé.');
        return;
      }
      if (mode === 'login') await signIn(email, password);
      else await register({ firstName: firstName.trim(), lastName: lastName.trim(), email, password });
      void queryClient.invalidateQueries({ queryKey: ['enrollments'] });
      router.back();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Une erreur est survenue.';
      setError(MESSAGES[msg] ?? msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: theme.text }]}>
          {mode === 'login' ? 'Bon retour !' : mode === 'register' ? 'Créer un compte' : 'Mot de passe oublié'}
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          {mode === 'login'
            ? 'Connectez-vous avec le même compte que sur le site.'
            : mode === 'register'
              ? 'Gratuit : commencez dès maintenant par les cours gratuits.'
              : 'Nous vous envoyons un lien pour choisir un nouveau mot de passe.'}
        </Text>

        {mode === 'register' ? (
          <View style={styles.rowFields}>
            <TextInput
              style={[field, { flex: 1 }]}
              placeholder="Prénom"
              placeholderTextColor={theme.textMuted}
              value={firstName}
              onChangeText={setFirstName}
              autoComplete="given-name"
              textContentType="givenName"
            />
            <TextInput
              style={[field, { flex: 1 }]}
              placeholder="Nom"
              placeholderTextColor={theme.textMuted}
              value={lastName}
              onChangeText={setLastName}
              autoComplete="family-name"
              textContentType="familyName"
            />
          </View>
        ) : null}
        <TextInput
          style={field}
          placeholder="Adresse email"
          placeholderTextColor={theme.textMuted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        {mode !== 'forgot' ? (
          <TextInput
            style={field}
            placeholder="Mot de passe"
            placeholderTextColor={theme.textMuted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            textContentType={mode === 'login' ? 'password' : 'newPassword'}
            onSubmitEditing={submit}
          />
        ) : null}

        {error ? <Text style={[styles.error, { color: theme.danger }]}>{error}</Text> : null}
        {notice ? <Text style={[styles.notice, { color: Brand.green }]}>{notice}</Text> : null}

        <Button
          label={mode === 'login' ? 'Se connecter' : mode === 'register' ? 'Créer mon compte' : 'Envoyer le lien'}
          onPress={submit}
          loading={busy}
          style={{ marginTop: Spacing.two }}
        />

        {mode === 'login' ? (
          <Pressable onPress={() => setMode('forgot')} style={styles.link}>
            <Text style={[styles.linkText, { color: theme.tint }]}>Mot de passe oublié ?</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setError(null);
            setNotice(null);
          }}
          style={styles.link}>
          <Text style={[styles.linkText, { color: theme.tint }]}>
            {mode === 'login' ? "Pas encore de compte ? S'inscrire" : 'Déjà un compte ? Se connecter'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: Spacing.four, gap: Spacing.three },
  title: { fontSize: 28, fontWeight: '900' },
  subtitle: { fontSize: 15, lineHeight: 22, marginBottom: Spacing.two },
  rowFields: { flexDirection: 'row', gap: Spacing.three },
  input: { borderWidth: 1, borderRadius: Radius.sm + 4, paddingHorizontal: Spacing.three, minHeight: 52, fontSize: 16 },
  error: { fontSize: 14, fontWeight: '600' },
  notice: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  link: { alignItems: 'center', paddingVertical: Spacing.two },
  linkText: { fontSize: 15, fontWeight: '700' },
});
