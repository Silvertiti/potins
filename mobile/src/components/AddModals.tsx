import React, { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { avatarColorForId, ioniconForLink, ThemeColors } from '../theme';
import { LinkType, Person } from '../types';
import { showAlert } from '../utils/notify';

// ============================================================
// 1. AJOUTER UNE PERSONNE (Prénom, Nom, Surnoms multiples, Photo)
// ============================================================
export function AddPersonModal({
  visible,
  colors,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  colors: ThemeColors;
  onClose: () => void;
  onSubmit: (data: {
    first_name: string;
    last_name: string;
    nicknames: string[];
    photoUri: string | null;
  }) => Promise<void>;
}) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [nickInput, setNickInput] = useState('');
  const [nicknames, setNicknames] = useState<string[]>([]);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setFirstName('');
      setLastName('');
      setNickInput('');
      setNicknames([]);
      setPhotoUri(null);
    }
  }, [visible]);

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert('Permission requise', 'Autorise la galerie pour choisir une photo.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setPhotoUri(res.assets[0].uri);
    }
  };

  const addNick = () => {
    const clean = nickInput.trim();
    if (!clean) return;
    if (!nicknames.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      setNicknames((prev) => [...prev, clean]);
    }
    setNickInput('');
  };

  const handleSave = async () => {
    if (!firstName.trim()) {
      showAlert('Prénom manquant', 'Entre au moins un prénom.');
      return;
    }
    const finalNicks = nickInput.trim()
      ? Array.from(new Set([...nicknames, nickInput.trim()]))
      : nicknames;
    setBusy(true);
    try {
      await onSubmit({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        nicknames: finalNicks,
        photoUri,
      });
      onClose();
    } catch (e) {
      showAlert('Erreur', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.text }]}>Nouvelle personne</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close-circle" size={24} color={colors.muted} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            {/* Photo picker */}
            <TouchableOpacity onPress={pickPhoto} style={styles.photoPickerRow}>
              <View style={[styles.photoCircle, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {photoUri ? (
                  <Image source={{ uri: photoUri }} style={styles.photoImg} />
                ) : (
                  <Ionicons name="camera-outline" size={26} color={colors.accent} />
                )}
              </View>
              <View>
                <Text style={[styles.photoLabel, { color: colors.text }]}>
                  {photoUri ? 'Changer la photo' : 'Ajouter une photo (optionnel)'}
                </Text>
                <Text style={[styles.photoSub, { color: colors.muted }]}>
                  Affichée dans le rond sur le graphe
                </Text>
              </View>
            </TouchableOpacity>

            <View style={styles.row2}>
              <View style={styles.flex1}>
                <Text style={[styles.label, { color: colors.muted }]}>Prénom *</Text>
                <TextInput
                  value={firstName}
                  onChangeText={setFirstName}
                  placeholder="ex: Camille"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { backgroundColor: colors.surface, color: colors.text }]}
                />
              </View>
              <View style={styles.flex1}>
                <Text style={[styles.label, { color: colors.muted }]}>Nom</Text>
                <TextInput
                  value={lastName}
                  onChangeText={setLastName}
                  placeholder="ex: Dupont"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { backgroundColor: colors.surface, color: colors.text }]}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.muted }]}>
                Surnoms (plusieurs possibles)
              </Text>
              <View style={styles.row2}>
                <TextInput
                  value={nickInput}
                  onChangeText={setNickInput}
                  onSubmitEditing={addNick}
                  placeholder="ex: Cam, La Boss..."
                  placeholderTextColor={colors.muted}
                  style={[styles.input, styles.flex1, { backgroundColor: colors.surface, color: colors.text }]}
                />
                <TouchableOpacity
                  onPress={addNick}
                  style={[styles.smallAddBtn, { backgroundColor: colors.text }]}
                >
                  <Ionicons name="add" size={20} color={colors.background} />
                </TouchableOpacity>
              </View>
              {nicknames.length > 0 && (
                <View style={styles.chipsWrap}>
                  {nicknames.map((n) => (
                    <TouchableOpacity
                      key={n}
                      onPress={() => setNicknames((prev) => prev.filter((x) => x !== n))}
                      style={[styles.chip, { backgroundColor: colors.surface }]}
                    >
                      <Text style={[styles.chipText, { color: colors.text }]}>« {n} »</Text>
                      <Ionicons name="close" size={14} color={colors.muted} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            <TouchableOpacity
              disabled={busy}
              onPress={handleSave}
              style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={styles.primaryBtnText}>
                {busy ? 'Ajout...' : 'Ajouter sur le graphe'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ============================================================
// 2. AJOUTER UN LIEN / POTIN ENTRE 2 PERSONNES
// ============================================================
export function AddLinkModal({
  visible,
  people,
  linkTypes,
  preselectedPersonId,
  colors,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  people: Person[];
  linkTypes: LinkType[];
  preselectedPersonId?: string | null;
  colors: ThemeColors;
  onClose: () => void;
  onSubmit: (data: {
    person_a_id: string;
    person_b_id: string;
    link_type_id: string;
    happened_at_label: string;
    description: string;
  }) => Promise<void>;
}) {
  const [personA, setPersonA] = useState<string>('');
  const [personB, setPersonB] = useState<string>('');
  const [linkTypeId, setLinkTypeId] = useState<string>('');
  const [whenLabel, setWhenLabel] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      const firstId = preselectedPersonId || people[0]?.id || '';
      const secondId = people.find((p) => p.id !== firstId)?.id || '';
      setPersonA(firstId);
      setPersonB(secondId);
      setLinkTypeId(linkTypes[0]?.id || '');
      setWhenLabel('');
      setDescription('');
    }
  }, [visible, preselectedPersonId, people, linkTypes]);

  const handleSave = async () => {
    if (!personA || !personB || personA === personB) {
      showAlert('Sélection invalide', 'Choisis deux personnes différentes.');
      return;
    }
    if (!linkTypeId) return;
    setBusy(true);
    try {
      await onSubmit({
        person_a_id: personA,
        person_b_id: personB,
        link_type_id: linkTypeId,
        happened_at_label: whenLabel.trim(),
        description: description.trim(),
      });
      onClose();
    } catch (e) {
      showAlert('Erreur', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const renderPersonPicker = (
    label: string,
    selectedId: string,
    excludeId: string,
    onSelect: (id: string) => void
  ) => (
    <View style={styles.fieldGroup}>
      <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
        {people.map((p) => {
          const disabled = p.id === excludeId;
          const active = p.id === selectedId;
          return (
            <TouchableOpacity
              key={p.id}
              disabled={disabled}
              onPress={() => onSelect(p.id)}
              style={[
                styles.personPickChip,
                {
                  backgroundColor: active ? colors.accent : colors.surface,
                  opacity: disabled ? 0.35 : 1,
                },
              ]}
            >
              <View style={[styles.tinyDot, { backgroundColor: avatarColorForId(p.id) }]} />
              <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                {p.first_name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.text }]}>Nouveau potin / lien</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close-circle" size={24} color={colors.muted} />
            </TouchableOpacity>
          </View>

          {people.length < 2 ? (
            <Text style={[styles.photoSub, { color: colors.muted, paddingVertical: 20 }]}>
              Ajoute au moins 2 personnes sur le graphe avant de créer un lien.
            </Text>
          ) : (
            <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
              {renderPersonPicker('Personne 1', personA, personB, setPersonA)}
              {renderPersonPicker('Personne 2', personB, personA, setPersonB)}

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.muted }]}>Type de lien (couleur)</Text>
                <View style={styles.chipsWrap}>
                  {linkTypes.map((lt) => {
                    const active = lt.id === linkTypeId;
                    return (
                      <TouchableOpacity
                        key={lt.id}
                        onPress={() => setLinkTypeId(lt.id)}
                        style={[
                          styles.typePickChip,
                          {
                            backgroundColor: active ? lt.color_hex : `${lt.color_hex}18`,
                            borderColor: lt.color_hex,
                          },
                        ]}
                      >
                        <Ionicons
                          name={ioniconForLink(lt.slug) as keyof typeof Ionicons.glyphMap}
                          size={14}
                          color={active ? '#FFFFFF' : lt.color_hex}
                        />
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? '#FFFFFF' : lt.color_hex },
                          ]}
                        >
                          {lt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.muted }]}>
                  Quand ça s&apos;est passé ?
                </Text>
                <TextInput
                  value={whenLabel}
                  onChangeText={setWhenLabel}
                  placeholder="ex: 14 novembre 2026, Soirée de samedi..."
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { backgroundColor: colors.surface, color: colors.text }]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.muted }]}>Description du potin</Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Raconte ce qui s'est passé..."
                  placeholderTextColor={colors.muted}
                  multiline
                  numberOfLines={3}
                  style={[
                    styles.textArea,
                    { backgroundColor: colors.surface, color: colors.text },
                  ]}
                />
              </View>

              <TouchableOpacity
                disabled={busy}
                onPress={handleSave}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={styles.primaryBtnText}>
                  {busy ? 'Enregistrement...' : 'Ajouter le lien'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ============================================================
// 3. CRÉER OU REJOINDRE UN COFFRE-FORT PAR CODE
// ============================================================
export function VaultActionModal({
  visible,
  colors,
  onClose,
  onCreateVault,
  onJoinVault,
}: {
  visible: boolean;
  colors: ThemeColors;
  onClose: () => void;
  onCreateVault: (name: string) => Promise<void>;
  onJoinVault: (code: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<'join' | 'create'>('join');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setCode('');
      setName('');
    }
  }, [visible]);

  const handleSubmit = async () => {
    setBusy(true);
    try {
      if (tab === 'join') {
        await onJoinVault(code);
      } else {
        await onCreateVault(name);
      }
      onClose();
    } catch (e) {
      showAlert('Oups', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.text }]}>Coffre-fort partagé</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close-circle" size={24} color={colors.muted} />
            </TouchableOpacity>
          </View>

          <View style={[styles.segRow, { backgroundColor: colors.surface }]}>
            <TouchableOpacity
              onPress={() => setTab('join')}
              style={[
                styles.segBtn,
                tab === 'join' && { backgroundColor: colors.card },
              ]}
            >
              <Text style={[styles.segText, { color: colors.text }]}>Rejoindre par code</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setTab('create')}
              style={[
                styles.segBtn,
                tab === 'create' && { backgroundColor: colors.card },
              ]}
            >
              <Text style={[styles.segText, { color: colors.text }]}>Créer un coffre</Text>
            </TouchableOpacity>
          </View>

          {tab === 'join' ? (
            <View style={styles.form}>
              <Text style={[styles.label, { color: colors.muted }]}>
                Numéro / code du coffre-fort (6 chiffres)
              </Text>
              <TextInput
                value={code}
                onChangeText={setCode}
                placeholder="ex: 482910"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                maxLength={8}
                style={[
                  styles.codeInput,
                  {
                    backgroundColor: colors.surface,
                    color: colors.accent,
                    borderColor: colors.border,
                  },
                ]}
              />
              <TouchableOpacity
                disabled={busy}
                onPress={handleSubmit}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Ionicons name="lock-open-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  {busy ? 'Ouverture...' : 'Ouvrir le coffre-fort'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.form}>
              <Text style={[styles.label, { color: colors.muted }]}>
                Nom du groupe / coffre-fort
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="ex: Bande de la Fac, Coloc..."
                placeholderTextColor={colors.muted}
                style={[styles.input, { backgroundColor: colors.surface, color: colors.text }]}
              />
              <Text style={[styles.photoSub, { color: colors.muted }]}>
                Un code secret à 6 chiffres sera généré automatiquement pour inviter tes potes.
              </Text>
              <TouchableOpacity
                disabled={busy}
                onPress={handleSubmit}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Ionicons name="lock-closed-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  {busy ? 'Création...' : 'Créer le coffre-fort'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 14,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 19, fontWeight: '800' },
  form: { gap: 14, paddingBottom: 10 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12.5, fontWeight: '700' },
  row2: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  flex1: { flex: 1 },
  input: { height: 46, borderRadius: 14, paddingHorizontal: 14, fontSize: 15 },
  textArea: {
    minHeight: 86,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  smallAddBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPickerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photoCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoImg: { width: 62, height: 62 },
  photoLabel: { fontSize: 14.5, fontWeight: '700' },
  photoSub: { fontSize: 12.5 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hScroll: { gap: 8, paddingVertical: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  personPickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  tinyDot: { width: 10, height: 10, borderRadius: 5 },
  typePickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.2,
  },
  chipText: { fontSize: 13, fontWeight: '700' },
  primaryBtn: {
    height: 50,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '700' },
  segRow: { flexDirection: 'row', padding: 4, borderRadius: 14, gap: 4 },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 11, alignItems: 'center' },
  segText: { fontSize: 13.5, fontWeight: '700' },
  codeInput: {
    height: 58,
    borderRadius: 16,
    borderWidth: 1.5,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 6,
    textAlign: 'center',
  },
});
