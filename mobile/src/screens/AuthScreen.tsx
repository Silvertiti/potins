import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../store/AppContext';
import { showAlert } from '../utils/notify';

const logoDarkInk = require('../../assets/logo-dark-ink.png');
const logoLightInk = require('../../assets/logo-light-ink.png');

export function AuthScreen() {
  const {
    colors,
    themeMode,
    apiUrl,
    setApiUrl,
    enterDemoMode,
    loginEmail,
    registerEmail,
    loginApple,
    loading,
  } = useApp();

  const [isRegister, setIsRegister] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showServerBox, setShowServerBox] = useState(false);
  const [serverDraft, setServerDraft] = useState(apiUrl);

  const handleEmailAuth = async () => {
    try {
      if (isRegister) {
        await registerEmail(displayName, email, password);
      } else {
        await loginEmail(email, password);
      }
    } catch (e) {
      showAlert('Connexion impossible', (e as Error).message);
    }
  };

  const handleApple = async () => {
    if (Platform.OS !== 'ios') {
      showAlert(
        'Sign in with Apple',
        "Disponible dans l'app native iOS. Utilise ton email + mot de passe ou le mode local ici."
      );
      return;
    }
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        throw new Error('Jeton Apple non reçu.');
      }
      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
        .filter(Boolean)
        .join(' ');
      await loginApple(credential.identityToken, fullName || undefined);
    } catch (e: unknown) {
      const err = e as { code?: string; message?: string };
      if (err.code === 'ERR_REQUEST_CANCELED') return;
      showAlert('Apple Sign-In', err.message || 'Erreur de connexion Apple.');
    }
  };

  const handleGoogle = () => {
    showAlert(
      'Google Sign-In',
      'Configure GOOGLE_CLIENT_ID sur le serveur pour activer Google OAuth. Utilise Email + mot de passe pour te connecter dès maintenant !'
    );
  };

  const saveServerUrl = async () => {
    await setApiUrl(serverDraft);
    setShowServerBox(false);
    showAlert('Serveur mis à jour', `API configurée sur ${serverDraft}`);
  };

  const isWeb = Platform.OS === 'web';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Logo Brand Hero */}
          <View style={styles.hero}>
            <Image
              source={themeMode === 'dark' ? logoLightInk : logoDarkInk}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>

          {/* Email + Password Sovereign Auth */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {isRegister && (
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Ton prénom ou pseudo"
                placeholderTextColor={colors.muted}
                style={[styles.input, { backgroundColor: colors.surface, color: colors.text }]}
              />
            )}
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Adresse email"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[styles.input, { backgroundColor: colors.surface, color: colors.text }]}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Mot de passe (8+ caractères)"
              placeholderTextColor={colors.muted}
              secureTextEntry
              style={[styles.input, { backgroundColor: colors.surface, color: colors.text }]}
            />

            <TouchableOpacity
              disabled={loading}
              onPress={handleEmailAuth}
              style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={styles.primaryBtnText}>
                {loading
                  ? 'Connexion...'
                  : isRegister
                  ? 'Créer mon compte'
                  : 'Se connecter'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setIsRegister((prev) => !prev)}
              style={styles.switchAuthBtn}
            >
              <Text style={[styles.switchAuthText, { color: colors.muted }]}>
                {isRegister
                  ? 'Déjà un compte ? Se connecter'
                  : "Pas encore de compte ? S'inscrire"}
              </Text>
            </TouchableOpacity>
          </View>

          {!isWeb && (
            <>
              <View style={styles.dividerRow}>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                <Text style={[styles.dividerText, { color: colors.muted }]}>ou continuer avec</Text>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              </View>

              {/* OAuth Buttons (Apple & Google) */}
              <View style={styles.oauthStack}>
                <TouchableOpacity
                  onPress={handleApple}
                  style={[styles.oauthBtn, { backgroundColor: colors.appleBtnBg }]}
                >
                  <Ionicons name="logo-apple" size={20} color={colors.appleBtnText} />
                  <Text style={[styles.oauthText, { color: colors.appleBtnText }]}>
                    Continuer avec Apple
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleGoogle}
                  style={[
                    styles.oauthBtn,
                    { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="logo-google" size={18} color="#EA4335" />
                  <Text style={[styles.oauthText, { color: colors.text }]}>
                    Continuer avec Google
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Immediate Local Mode for Testing on iPhone without Server */}
              <TouchableOpacity
                onPress={enterDemoMode}
                style={[
                  styles.demoBtn,
                  { backgroundColor: colors.accentSoft, borderColor: `${colors.accent}40` },
                ]}
              >
                <Ionicons name="sparkles" size={18} color={colors.accent} />
                <Text style={[styles.demoBtnText, { color: colors.accent }]}>
                  Tester l&apos;app en mode local (sans serveur)
                </Text>
              </TouchableOpacity>
            </>
          )}

          {/* Sovereign Server URL config */}
          <TouchableOpacity
            onPress={() => setShowServerBox((s) => !s)}
            style={styles.serverToggle}
          >
            <Ionicons name="server-outline" size={14} color={colors.muted} />
            <Text style={[styles.serverToggleText, { color: colors.muted }]}>
              Serveur souverain : {apiUrl}
            </Text>
          </TouchableOpacity>

          {showServerBox && (
            <View style={[styles.serverBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <TextInput
                value={serverDraft}
                onChangeText={setServerDraft}
                placeholder="http://192.168.1.X:3000"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                style={[styles.input, { backgroundColor: colors.surface, color: colors.text }]}
              />
              <TouchableOpacity
                onPress={saveServerUrl}
                style={[styles.saveServerBtn, { backgroundColor: colors.text }]}
              >
                <Text style={{ color: colors.background, fontWeight: '700', fontSize: 13 }}>
                  Enregistrer l&apos;URL API
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  container: {
    paddingHorizontal: 22,
    paddingVertical: 24,
    gap: 16,
    ...(Platform.OS === 'web' ? { maxWidth: 460, width: '100%', alignSelf: 'center' as const } : {}),
  },
  hero: { alignItems: 'center', marginTop: 18, marginBottom: 28 },
  logo: { width: '100%', maxWidth: 440, height: 215 },
  oauthStack: { gap: 10 },
  oauthBtn: {
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  oauthText: { fontSize: 15.5, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12.5, fontWeight: '600' },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 14, fontSize: 15 },
  primaryBtn: {
    height: 50,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '700' },
  switchAuthBtn: { alignItems: 'center', paddingTop: 6 },
  switchAuthText: { fontSize: 13.5, fontWeight: '600' },
  demoBtn: {
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  demoBtnText: { fontSize: 14.5, fontWeight: '700' },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  serverToggleText: { fontSize: 12 },
  serverBox: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 8 },
  saveServerBtn: { height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
