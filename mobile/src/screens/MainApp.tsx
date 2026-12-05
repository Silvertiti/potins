import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { AddLinkModal, AddPersonModal, VaultActionModal } from '../components/AddModals';
import { GossipGraph } from '../components/GossipGraph';
import { LinkDetailSheet } from '../components/LinkDetailSheet';
import { OnboardingTour } from '../components/OnboardingTour';
import { PersonRecapSheet } from '../components/PersonRecapSheet';
import { useApp } from '../store/AppContext';
import { avatarColorForId } from '../theme';
import { GossipLink, Person } from '../types';
import { confirmAction, showAlert } from '../utils/notify';

const ONBOARDING_KEY = 'potins_onboarding_done_v1';

const PROFILE_COLORS = [
  '#FF4D6D',
  '#8B5CF6',
  '#EC4899',
  '#F59E0B',
  '#10B981',
  '#3B82F6',
  '#111114',
];

export function MainApp() {
  const {
    mode,
    apiUrl,
    setApiUrl,
    themeMode,
    colors,
    toggleTheme,
    user,
    vaults,
    activeVaultId,
    graph,
    selectVault,
    createVault,
    joinVaultByCode,
    leaveVault,
    createPerson,
    updatePerson,
    addPersonComment,
    deletePersonComment,
    updatePersonPhoto,
    movePerson,
    deletePerson,
    createLink,
    deleteLink,
    importLinkToSolo,
    resolveMediaUrl,
    logout,
    deleteAccount,
    resetDemo,
    updateUserProfile,
    updateUserAvatar,
    removeUserAvatar,
    triggerHaptic,
  } = useApp();

  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [showAddLink, setShowAddLink] = useState(false);
  const [linkPreselectPerson, setLinkPreselectPerson] = useState<string | null>(null);
  const [showVaultModal, setShowVaultModal] = useState(false);
  const [showVaultPicker, setShowVaultPicker] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then((seen) => {
        if (!seen) setShowOnboarding(true);
      })
      .catch(() => {});
  }, []);

  const finishOnboarding = () => {
    setShowOnboarding(false);
    AsyncStorage.setItem(ONBOARDING_KEY, '1').catch(() => {});
  };
  const [serverDraft, setServerDraft] = useState(apiUrl);
  const [nameDraft, setNameDraft] = useState('');
  const [bioDraft, setBioDraft] = useState('');
  const [colorDraft, setColorDraft] = useState('#FF4D6D');
  const [profileSaved, setProfileSaved] = useState(false);

  const selectedLink: GossipLink | null = useMemo(
    () => graph?.links.find((l) => l.id === selectedLinkId) || null,
    [graph, selectedLinkId]
  );

  const selectedPerson: Person | null = useMemo(
    () => graph?.people.find((p) => p.id === selectedPersonId) || null,
    [graph, selectedPersonId]
  );

  const searchResults = useMemo(() => {
    if (!graph) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return graph.people;
    return graph.people.filter(
      (p) =>
        p.first_name.toLowerCase().includes(q) ||
        p.last_name.toLowerCase().includes(q) ||
        p.nicknames.some((n) => n.toLowerCase().includes(q))
    );
  }, [graph, searchQuery]);

  const handleAddPersonSubmit = async (data: {
    first_name: string;
    last_name: string;
    nicknames: string[];
    photoUri: string | null;
  }) => {
    const idx = graph?.people.length || 0;
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    await createPerson({
      ...data,
      pos_x: 90 + col * 115,
      pos_y: 120 + row * 145,
    });
  };

  const handleDeleteAccount = () => {
    confirmAction(
      'Supprimer mon compte ?',
      'Ton compte et ton espace solo seront supprimés définitivement.',
      'Supprimer',
      deleteAccount
    );
  };

  const userInitial = (user?.display_name?.[0] || 'P').toUpperCase();
  const userAvatarUrl = resolveMediaUrl(user?.avatar_url || null);
  const userAvatarColor = user?.avatar_color || '#FF4D6D';

  const openProfile = () => {
    triggerHaptic('light');
    setServerDraft(apiUrl);
    setNameDraft(user?.display_name || '');
    setBioDraft(user?.bio || '');
    setColorDraft(user?.avatar_color || '#FF4D6D');
    setProfileSaved(false);
    setShowProfileModal(true);
  };

  const pickUserAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert('Permission requise', 'Autorise la galerie pour choisir ta photo de profil.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      await updateUserAvatar(res.assets[0].uri);
    }
  };

  const saveProfile = async () => {
    if (!nameDraft.trim()) {
      showAlert('Pseudo requis', 'Entre un prénom ou pseudo.');
      return;
    }
    await updateUserProfile({
      display_name: nameDraft.trim(),
      bio: bioDraft.trim(),
      avatar_color: colorDraft,
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 1800);
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={['top', 'bottom']}
    >
      {/* 100% Full-Screen Infinite Graph Canvas (Zero Bottom Bar) */}
      <View style={styles.body}>
        {graph && (
          <GossipGraph
            vault={graph.vault}
            userInitial={userInitial}
            userAvatarUrl={userAvatarUrl}
            userAvatarColor={userAvatarColor}
            people={graph.people}
            links={graph.links}
            linkTypes={graph.link_types}
            colors={colors}
            selectedLinkId={selectedLinkId}
            selectedPersonId={selectedPersonId}
            resolveMediaUrl={resolveMediaUrl}
            onPressVaultPill={() => {
              triggerHaptic('light');
              setShowVaultPicker(true);
            }}
            onPressSearch={() => {
              triggerHaptic('light');
              setShowSearchModal(true);
            }}
            onPressProfile={openProfile}
            onSelectLink={(link) => {
              triggerHaptic('light');
              setSelectedLinkId(link.id);
            }}
            onSelectPerson={(person) => {
              triggerHaptic('light');
              setSelectedPersonId(person.id);
            }}
            onMovePerson={movePerson}
          />
        )}

        {/* Floating Coral (+) Button at Bottom-Left (Person or Link only) */}
        <TouchableOpacity
          onPress={() => {
            triggerHaptic('medium');
            setShowAddMenu(true);
          }}
          activeOpacity={0.88}
          style={[styles.fabLeft, { backgroundColor: colors.accent }]}
        >
          <Ionicons name="add" size={28} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* ==================== QUICK ADD MENU (+ Person or + Link) ==================== */}
      <Modal
        visible={showAddMenu}
        animationType="fade"
        transparent
        onRequestClose={() => setShowAddMenu(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={styles.sheetBackdrop}
            activeOpacity={1}
            onPress={() => setShowAddMenu(false)}
          />
          <View
            style={[
              styles.sheetBox,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <Text style={[styles.sheetTitle, { color: colors.text }]}>
              Ajouter dans « {graph?.vault.name} »
            </Text>

            <TouchableOpacity
              onPress={() => {
                setShowAddMenu(false);
                setShowAddPerson(true);
              }}
              style={[styles.rowCard, { backgroundColor: colors.surface }]}
            >
              <Ionicons name="person-add-outline" size={20} color={colors.accent} />
              <View>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Nouvelle personne</Text>
                <Text style={[styles.rowMeta, { color: colors.muted }]}>
                  Rond + photo + surnoms
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setShowAddMenu(false);
                setLinkPreselectPerson(null);
                setShowAddLink(true);
              }}
              style={[styles.rowCard, { backgroundColor: colors.surface }]}
            >
              <Ionicons name="git-compare-outline" size={20} color="#8B5CF6" />
              <View>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Nouveau potin / lien
                </Text>
                <Text style={[styles.rowMeta, { color: colors.muted }]}>
                  Relier 2 personnes avec un type coloré
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ==================== VAULT SWITCHER SHEET (Solo & Coffres-forts) ==================== */}
      <Modal
        visible={showVaultPicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowVaultPicker(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={styles.sheetBackdrop}
            activeOpacity={1}
            onPress={() => setShowVaultPicker(false)}
          />
          <View
            style={[
              styles.sheetBox,
              { backgroundColor: colors.card, borderColor: colors.border, maxHeight: '78%' },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Mes Espaces</Text>
              <TouchableOpacity onPress={() => setShowVaultPicker(false)}>
                <Ionicons name="close-circle" size={24} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.sheetList} showsVerticalScrollIndicator={false}>
              {vaults.map((v) => {
                const isCurrent = v.id === activeVaultId;
                return (
                  <TouchableOpacity
                    key={v.id}
                    onPress={async () => {
                      setShowVaultPicker(false);
                      await selectVault(v.id);
                    }}
                    onLongPress={
                      v.kind === 'shared'
                        ? () =>
                            confirmAction(
                              `Quitter « ${v.name} » ?`,
                              'Tes potins importés en Solo seront gardés.',
                              'Quitter',
                              () => leaveVault(v.id)
                            )
                        : undefined
                    }
                    style={[
                      styles.rowCard,
                      {
                        backgroundColor: isCurrent ? colors.accentSoft : colors.surface,
                        justifyContent: 'space-between',
                      },
                    ]}
                  >
                    <View style={styles.rowLeft}>
                      <Ionicons
                        name={v.kind === 'solo' ? 'person' : 'lock-closed'}
                        size={19}
                        color={isCurrent ? colors.accent : colors.text}
                      />
                      <View style={styles.flex1}>
                        <Text
                          style={[
                            styles.rowTitle,
                            { color: isCurrent ? colors.accent : colors.text },
                          ]}
                        >
                          {v.name}
                        </Text>
                        <Text style={[styles.rowMeta, { color: colors.muted }]}>
                          {v.kind === 'solo'
                            ? `Solo + importés · ${v.links_count} liens`
                            : `${v.members_count} potes · ${v.links_count} potins`}
                        </Text>
                      </View>
                    </View>

                    {v.code ? (
                      <TouchableOpacity
                        onPress={() =>
                          showAlert(
                            `Code « ${v.name} »`,
                            `Partage ce code à tes potes :\n\n#${v.code}`
                          )
                        }
                        style={[styles.codePill, { backgroundColor: colors.card }]}
                      >
                        <Text style={[styles.codePillText, { color: colors.accent }]}>
                          #{v.code}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      isCurrent && (
                        <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                      )
                    )}
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                onPress={() => {
                  setShowVaultPicker(false);
                  setShowVaultModal(true);
                }}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Ionicons name="lock-open-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Créer ou rejoindre par code</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ==================== SEARCH SHEET (Name or Nicknames) ==================== */}
      <Modal
        visible={showSearchModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowSearchModal(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={styles.sheetBackdrop}
            activeOpacity={1}
            onPress={() => setShowSearchModal(false)}
          />
          <View
            style={[
              styles.sheetBox,
              { backgroundColor: colors.card, borderColor: colors.border, height: '72%' },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Rechercher</Text>
              <TouchableOpacity onPress={() => setShowSearchModal(false)}>
                <Ionicons name="close-circle" size={24} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.searchBar,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Prénom, nom ou surnom..."
                placeholderTextColor={colors.muted}
                autoFocus
                style={[styles.searchInput, { color: colors.text }]}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={18} color={colors.muted} />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView contentContainerStyle={styles.sheetList} keyboardShouldPersistTaps="handled">
              {searchResults.map((p) => {
                const uri = resolveMediaUrl(p.photo_url);
                return (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => {
                      setShowSearchModal(false);
                      setSelectedPersonId(p.id);
                    }}
                    style={[styles.rowCard, { backgroundColor: colors.surface }]}
                  >
                    <View
                      style={[styles.searchAvatar, { backgroundColor: avatarColorForId(p.id) }]}
                    >
                      {uri ? (
                        <Image source={{ uri }} style={styles.searchAvatarImg} />
                      ) : (
                        <Text style={styles.searchInitials}>
                          {(p.first_name[0] || '') + (p.last_name[0] || '')}
                        </Text>
                      )}
                    </View>
                    <View style={styles.flex1}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>
                        {p.first_name} {p.last_name}
                      </Text>
                      <Text style={[styles.rowMeta, { color: colors.muted }]} numberOfLines={1}>
                        {p.nicknames.length > 0
                          ? `Surnoms : ${p.nicknames.join(', ')}`
                          : 'Aucun surnom'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
              {searchResults.length === 0 && (
                <Text style={[styles.rowMeta, { color: colors.muted, textAlign: 'center', marginTop: 20 }]}>
                  Aucun résultat dans « {graph?.vault.name} ».
                </Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ==================== PROFILE & SETTINGS SHEET ==================== */}
      <Modal
        visible={showProfileModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowProfileModal(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={styles.sheetBackdrop}
            activeOpacity={1}
            onPress={() => setShowProfileModal(false)}
          />
          <View
            style={[
              styles.sheetBox,
              { backgroundColor: colors.card, borderColor: colors.border, maxHeight: '82%' },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Profil &amp; Réglages</Text>
              <TouchableOpacity onPress={() => setShowProfileModal(false)}>
                <Ionicons name="close-circle" size={24} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.sheetList}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* User PP + Identity Customization */}
              <View style={[styles.profileHeroCard, { backgroundColor: colors.surface }]}>
                <TouchableOpacity onPress={pickUserAvatar} style={styles.ppWrap} activeOpacity={0.85}>
                  <View
                    style={[
                      styles.profileAvatarLarge,
                      {
                        backgroundColor: colorDraft,
                        borderColor: colorDraft,
                      },
                    ]}
                  >
                    {userAvatarUrl ? (
                      <Image source={{ uri: userAvatarUrl }} style={styles.profileAvatarImg} />
                    ) : (
                      <Text style={styles.profileInitialsLarge}>
                        {(nameDraft.trim()[0] || userInitial).toUpperCase()}
                      </Text>
                    )}
                  </View>
                  <View style={[styles.camBadge, { backgroundColor: colors.text }]}>
                    <Ionicons name="camera" size={14} color={colors.background} />
                  </View>
                </TouchableOpacity>

                <View style={styles.ppActions}>
                  <TouchableOpacity onPress={pickUserAvatar}>
                    <Text style={[styles.ppActionLink, { color: colors.accent }]}>
                      {userAvatarUrl ? 'Changer ma photo (PP)' : 'Ajouter une photo (PP)'}
                    </Text>
                  </TouchableOpacity>
                  {userAvatarUrl && (
                    <TouchableOpacity onPress={removeUserAvatar}>
                      <Text style={[styles.rowMeta, { color: colors.muted }]}>
                        Retirer la photo
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.profileFields}>
                  <Text style={[styles.sectionLabel, { color: colors.muted }]}>
                    PSEUDO / PRÉNOM
                  </Text>
                  <TextInput
                    value={nameDraft}
                    onChangeText={setNameDraft}
                    placeholder="Ton prénom ou pseudo"
                    placeholderTextColor={colors.muted}
                    style={[styles.serverInput, { backgroundColor: colors.card, color: colors.text }]}
                  />

                  <Text style={[styles.sectionLabel, { color: colors.muted, marginTop: 4 }]}>
                    BIO / STATUT (OPTIONNEL)
                  </Text>
                  <TextInput
                    value={bioDraft}
                    onChangeText={setBioDraft}
                    placeholder="ex: Toujours au courant"
                    placeholderTextColor={colors.muted}
                    maxLength={120}
                    style={[styles.serverInput, { backgroundColor: colors.card, color: colors.text }]}
                  />

                  <Text style={[styles.sectionLabel, { color: colors.muted, marginTop: 4 }]}>
                    COULEUR PERSO
                  </Text>
                  <View style={styles.colorSwatchRow}>
                    {PROFILE_COLORS.map((hex) => {
                      const active = colorDraft.toLowerCase() === hex.toLowerCase();
                      return (
                        <TouchableOpacity
                          key={hex}
                          onPress={() => setColorDraft(hex)}
                          style={[
                            styles.colorSwatch,
                            {
                              backgroundColor: hex,
                              borderWidth: active ? 3 : 0,
                              borderColor: colors.text,
                            },
                          ]}
                        >
                          {active && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <TouchableOpacity
                    onPress={saveProfile}
                    style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
                  >
                    <Ionicons
                      name={profileSaved ? 'checkmark-circle' : 'save-outline'}
                      size={17}
                      color="#FFFFFF"
                    />
                    <Text style={styles.primaryBtnText}>
                      {profileSaved ? 'Profil enregistré !' : 'Enregistrer mon profil'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                onPress={toggleTheme}
                style={[
                  styles.rowCard,
                  { backgroundColor: colors.surface, justifyContent: 'space-between' },
                ]}
              >
                <View style={styles.rowLeft}>
                  <Ionicons
                    name={themeMode === 'dark' ? 'moon' : 'sunny'}
                    size={20}
                    color={colors.accent}
                  />
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Thème {themeMode === 'dark' ? 'Sombre' : 'Clair'}
                  </Text>
                </View>
                <Text style={[styles.rowMeta, { color: colors.accent, fontWeight: '700' }]}>
                  Changer
                </Text>
              </TouchableOpacity>

              <View style={[styles.serverCard, { backgroundColor: colors.surface }]}>
                <Text style={[styles.sectionLabel, { color: colors.muted }]}>
                  SERVEUR SOUVERAIN (RUST API)
                </Text>
                <TextInput
                  value={serverDraft}
                  onChangeText={setServerDraft}
                  autoCapitalize="none"
                  placeholder="http://192.168.1.X:3000"
                  placeholderTextColor={colors.muted}
                  style={[styles.serverInput, { backgroundColor: colors.card, color: colors.text }]}
                />
                <TouchableOpacity
                  onPress={async () => {
                    await setApiUrl(serverDraft);
                    showAlert('URL enregistrée', serverDraft);
                  }}
                  style={[styles.serverSaveBtn, { backgroundColor: colors.text }]}
                >
                  <Text style={{ color: colors.background, fontWeight: '700' }}>
                    Sauvegarder l&apos;URL
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => {
                  setShowProfileModal(false);
                  setShowOnboarding(true);
                }}
                style={[styles.rowCard, { backgroundColor: colors.surface }]}
              >
                <Ionicons name="sparkles-outline" size={20} color={colors.accent} />
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Revoir le guide de démarrage
                </Text>
              </TouchableOpacity>

              {mode === 'demo' && (
                <TouchableOpacity
                  onPress={async () => {
                    await resetDemo();
                    setShowProfileModal(false);
                  }}
                  style={[styles.rowCard, { backgroundColor: colors.surface }]}
                >
                  <Ionicons name="refresh" size={20} color={colors.text} />
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Réinitialiser les données démo
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={async () => {
                  setShowProfileModal(false);
                  await logout();
                }}
                style={[styles.rowCard, { backgroundColor: colors.surface }]}
              >
                <Ionicons name="log-out-outline" size={20} color={colors.text} />
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {mode === 'demo' ? "Retour à l'écran de connexion" : 'Se déconnecter'}
                </Text>
              </TouchableOpacity>

              {mode === 'api' && (
                <TouchableOpacity
                  onPress={handleDeleteAccount}
                  style={[styles.rowCard, { backgroundColor: colors.surface }]}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                  <Text style={[styles.rowTitle, { color: colors.danger }]}>
                    Supprimer mon compte
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ==================== GRAPH DETAIL & ADD MODALS ==================== */}
      {graph && (
        <>
          <LinkDetailSheet
            visible={Boolean(selectedLink)}
            link={selectedLink}
            vault={graph.vault}
            people={graph.people}
            linkTypes={graph.link_types}
            colors={colors}
            resolveMediaUrl={resolveMediaUrl}
            onClose={() => setSelectedLinkId(null)}
            onSelectPerson={(p) => setSelectedPersonId(p.id)}
            onImportToSolo={importLinkToSolo}
            onDelete={deleteLink}
          />

          <PersonRecapSheet
            visible={Boolean(selectedPerson)}
            person={selectedPerson}
            people={graph.people}
            links={graph.links}
            linkTypes={graph.link_types}
            colors={colors}
            resolveMediaUrl={resolveMediaUrl}
            onClose={() => setSelectedPersonId(null)}
            onSelectLink={(l) => setSelectedLinkId(l.id)}
            onAddLinkForPerson={(pid) => {
              setLinkPreselectPerson(pid);
              setShowAddLink(true);
            }}
            onUpdatePerson={updatePerson}
            onAddComment={addPersonComment}
            onDeleteComment={deletePersonComment}
            onUpdatePhoto={updatePersonPhoto}
            onDeletePerson={deletePerson}
          />

          <AddPersonModal
            visible={showAddPerson}
            colors={colors}
            onClose={() => setShowAddPerson(false)}
            onSubmit={handleAddPersonSubmit}
          />

          <AddLinkModal
            visible={showAddLink}
            people={graph.people}
            linkTypes={graph.link_types}
            preselectedPersonId={linkPreselectPerson}
            colors={colors}
            onClose={() => setShowAddLink(false)}
            onSubmit={async (data) => {
              await createLink(data);
            }}
          />
        </>
      )}

      <VaultActionModal
        visible={showVaultModal}
        colors={colors}
        onClose={() => setShowVaultModal(false)}
        onCreateVault={async (name) => {
          const v = await createVault(name);
          if (v.code) {
            showAlert('Coffre-fort créé !', `Code à partager à tes potes : #${v.code}`);
          }
        }}
        onJoinVault={async (code) => {
          await joinVaultByCode(code);
        }}
      />

      <OnboardingTour
        visible={showOnboarding}
        colors={colors}
        onDone={finishOnboarding}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { flex: 1 },
  flex1: { flex: 1 },
  fabLeft: {
    position: 'absolute',
    left: 16,
    bottom: 18,
    zIndex: 40,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF4D6D',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  sheetOverlay: { flex: 1, justifyContent: 'flex-end' },
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  sheetBox: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 12,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: { fontSize: 18.5, fontWeight: '800' },
  sheetList: { gap: 10, paddingBottom: 8 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowMeta: { fontSize: 12.5 },
  codePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  codePillText: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.7 },
  primaryBtn: {
    height: 48,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, fontSize: 15 },
  searchAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  searchAvatarImg: { width: 42, height: 42 },
  searchInitials: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  profileHeroCard: {
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  ppWrap: { position: 'relative' },
  profileAvatarLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  profileAvatarImg: { width: '100%', height: '100%' },
  profileInitialsLarge: { color: '#FFFFFF', fontSize: 30, fontWeight: '800' },
  camBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ppActions: { alignItems: 'center', gap: 4 },
  ppActionLink: { fontSize: 14, fontWeight: '700' },
  profileFields: { width: '100%', gap: 7, marginTop: 4 },
  colorSwatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  colorSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.7 },
  serverCard: { padding: 14, borderRadius: 16, gap: 10 },
  serverInput: { height: 42, borderRadius: 12, paddingHorizontal: 12, fontSize: 14 },
  serverSaveBtn: { height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
