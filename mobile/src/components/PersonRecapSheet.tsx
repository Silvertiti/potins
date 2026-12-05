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
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { avatarColorForId, ThemeColors } from '../theme';
import { GossipLink, LinkType, Person } from '../types';
import { confirmAction, showAlert } from '../utils/notify';

interface Props {
  visible: boolean;
  person: Person | null;
  people: Person[];
  links: GossipLink[];
  linkTypes: LinkType[];
  colors: ThemeColors;
  resolveMediaUrl: (url: string | null) => string | null;
  onClose: () => void;
  onSelectLink: (link: GossipLink) => void;
  onAddLinkForPerson: (personId: string) => void;
  onUpdatePerson: (
    personId: string,
    input: { first_name?: string; last_name?: string; nicknames?: string[]; rating?: number | null }
  ) => Promise<void>;
  onAddComment: (personId: string, content: string) => Promise<void>;
  onDeleteComment: (personId: string, commentId: string) => Promise<void>;
  onUpdatePhoto: (personId: string, uri: string) => Promise<void>;
  onDeletePerson: (personId: string) => Promise<void>;
}

export function PersonRecapSheet({
  visible,
  person,
  people,
  links,
  linkTypes,
  colors,
  resolveMediaUrl,
  onClose,
  onSelectLink,
  onAddLinkForPerson,
  onUpdatePerson,
  onAddComment,
  onDeleteComment,
  onUpdatePhoto,
  onDeletePerson,
}: Props) {
  const [newNick, setNewNick] = useState('');
  const [newComment, setNewComment] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');

  useEffect(() => {
    if (person) {
      setFirstName(person.first_name);
      setLastName(person.last_name);
      setEditingName(false);
      setNewNick('');
      setNewComment('');
    }
  }, [person]);

  const personLinks = useMemo(() => {
    if (!person) return [];
    return links.filter((l) => l.person_a_id === person.id || l.person_b_id === person.id);
  }, [person, links]);

  const stats = useMemo(() => {
    const map = new Map<string, { lt: LinkType; count: number }>();
    for (const l of personLinks) {
      const lt = linkTypes.find((t) => t.id === l.link_type_id);
      if (!lt) continue;
      const cur = map.get(lt.id);
      if (cur) cur.count += 1;
      else map.set(lt.id, { lt, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [personLinks, linkTypes]);

  if (!person) return null;

  const photoUri = resolveMediaUrl(person.photo_url);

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
      await onUpdatePhoto(person.id, res.assets[0].uri);
    }
  };

  const addNickname = async () => {
    const clean = newNick.trim();
    if (!clean) return;
    const exists = person.nicknames.some((n) => n.toLowerCase() === clean.toLowerCase());
    if (!exists) {
      await onUpdatePerson(person.id, { nicknames: [...person.nicknames, clean] });
    }
    setNewNick('');
  };

  const removeNickname = async (nick: string) => {
    await onUpdatePerson(person.id, {
      nicknames: person.nicknames.filter((n) => n !== nick),
    });
  };

  const saveName = async () => {
    if (!firstName.trim()) return;
    await onUpdatePerson(person.id, { first_name: firstName, last_name: lastName });
    setEditingName(false);
  };

  const handleStarPress = async (star: number) => {
    const nextRating = person.rating === star ? null : star;
    await onUpdatePerson(person.id, { rating: nextRating });
  };

  const submitComment = async () => {
    const clean = newComment.trim();
    if (!clean) return;
    await onAddComment(person.id, clean);
    setNewComment('');
  };

  const formatShortDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    } catch {
      return '';
    }
  };

  const handleDelete = () => {
    confirmAction(
      `Supprimer ${person.first_name} ?`,
      'Tous ses liens dans cet espace seront également supprimés.',
      'Supprimer',
      async () => {
        await onDeletePerson(person.id);
        onClose();
      }
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Top Profile Row */}
            <View style={styles.profileRow}>
              <TouchableOpacity onPress={pickPhoto} style={styles.photoWrap}>
                <View style={[styles.bigAvatar, { backgroundColor: avatarColorForId(person.id) }]}>
                  {photoUri ? (
                    <Image source={{ uri: photoUri }} style={styles.bigAvatarImg} />
                  ) : (
                    <Text style={styles.bigInitials}>
                      {(person.first_name[0] || '') + (person.last_name[0] || '')}
                    </Text>
                  )}
                </View>
                <View style={[styles.camBadge, { backgroundColor: colors.accent }]}>
                  <Ionicons name="camera" size={13} color="#FFFFFF" />
                </View>
              </TouchableOpacity>

              <View style={styles.profileInfo}>
                <Text style={[styles.kicker, { color: colors.accent }]}>FICHE RÉCAP</Text>
                {editingName ? (
                  <View style={styles.editNameBox}>
                    <TextInput
                      value={firstName}
                      onChangeText={setFirstName}
                      placeholder="Prénom"
                      placeholderTextColor={colors.muted}
                      style={[
                        styles.smallInput,
                        { backgroundColor: colors.surface, color: colors.text },
                      ]}
                    />
                    <TextInput
                      value={lastName}
                      onChangeText={setLastName}
                      placeholder="Nom"
                      placeholderTextColor={colors.muted}
                      style={[
                        styles.smallInput,
                        { backgroundColor: colors.surface, color: colors.text },
                      ]}
                    />
                    <TouchableOpacity
                      onPress={saveName}
                      style={[styles.saveChip, { backgroundColor: colors.accent }]}
                    >
                      <Text style={styles.saveChipText}>Enregistrer</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={() => setEditingName(true)}
                    style={styles.nameRow}
                  >
                    <Text style={[styles.fullName, { color: colors.text }]}>
                      {person.first_name} {person.last_name}
                    </Text>
                    <Ionicons name="pencil" size={15} color={colors.muted} />
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity onPress={onClose} hitSlop={10}>
                <Ionicons name="close-circle" size={26} color={colors.muted} />
              </TouchableOpacity>
            </View>

            {/* Multiple Nicknames */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.muted }]}>SURNOMS</Text>
              <View style={styles.chipsWrap}>
                {person.nicknames.map((nick) => (
                  <View
                    key={nick}
                    style={[styles.nickChip, { backgroundColor: colors.surface }]}
                  >
                    <Text style={[styles.nickText, { color: colors.text }]}>« {nick} »</Text>
                    <TouchableOpacity onPress={() => removeNickname(nick)} hitSlop={6}>
                      <Ionicons name="close" size={14} color={colors.muted} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
              <View style={styles.addNickRow}>
                <TextInput
                  value={newNick}
                  onChangeText={setNewNick}
                  placeholder="Ajouter un surnom..."
                  placeholderTextColor={colors.muted}
                  onSubmitEditing={addNickname}
                  style={[
                    styles.nickInput,
                    { backgroundColor: colors.surface, color: colors.text },
                  ]}
                />
                <TouchableOpacity
                  onPress={addNickname}
                  style={[styles.addNickBtn, { backgroundColor: colors.text }]}
                >
                  <Ionicons name="add" size={18} color={colors.background} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Rating (1-5 Stars) */}
            <View style={styles.section}>
              <View style={styles.ratingHeader}>
                <Text style={[styles.sectionTitle, { color: colors.muted }]}>NOTE</Text>
                <Text style={[styles.ratingValue, { color: colors.accent }]}>
                  {person.rating ? `${person.rating} / 5` : 'Pas encore noté'}
                </Text>
              </View>
              <View style={[styles.starsRow, { backgroundColor: colors.surface }]}>
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = (person.rating || 0) >= star;
                  return (
                    <TouchableOpacity
                      key={star}
                      onPress={() => handleStarPress(star)}
                      hitSlop={6}
                      style={styles.starBtn}
                    >
                      <Ionicons
                        name={filled ? 'star' : 'star-outline'}
                        size={26}
                        color={filled ? '#F59E0B' : colors.muted}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Notes & Comments Thread */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.muted }]}>
                NOTES &amp; COMMENTAIRES ({(person.comments || []).length})
              </Text>

              <View style={styles.addNickRow}>
                <TextInput
                  value={newComment}
                  onChangeText={setNewComment}
                  placeholder="Écrire une note ou un commentaire..."
                  placeholderTextColor={colors.muted}
                  onSubmitEditing={submitComment}
                  style={[
                    styles.nickInput,
                    { backgroundColor: colors.surface, color: colors.text },
                  ]}
                />
                <TouchableOpacity
                  onPress={submitComment}
                  style={[styles.addNickBtn, { backgroundColor: colors.accent }]}
                >
                  <Ionicons name="send" size={16} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              {(person.comments || []).length > 0 && (
                <View style={styles.commentsList}>
                  {(person.comments || []).map((c) => (
                    <View
                      key={c.id}
                      style={[styles.commentCard, { backgroundColor: colors.surface }]}
                    >
                      <View style={styles.commentTop}>
                        <Text style={[styles.commentAuthor, { color: colors.accent }]}>
                          {c.author_name}
                        </Text>
                        <View style={styles.commentMetaRight}>
                          <Text style={[styles.linkDate, { color: colors.muted }]}>
                            {formatShortDate(c.created_at)}
                          </Text>
                          <TouchableOpacity
                            onPress={() => onDeleteComment(person.id, c.id)}
                            hitSlop={8}
                          >
                            <Ionicons name="close" size={14} color={colors.muted} />
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={[styles.commentBody, { color: colors.text }]}>
                        {c.content}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Stats Summary */}
            {stats.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.muted }]}>
                  BILAN ({personLinks.length} {personLinks.length > 1 ? 'LIENS' : 'LIEN'})
                </Text>
                <View style={styles.chipsWrap}>
                  {stats.map(({ lt, count }) => (
                    <View
                      key={lt.id}
                      style={[styles.statPill, { backgroundColor: `${lt.color_hex}1F` }]}
                    >
                      <View style={[styles.dot, { backgroundColor: lt.color_hex }]} />
                      <Text style={[styles.statText, { color: lt.color_hex }]}>
                        {count} {lt.label}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Links History */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.muted }]}>
                SES POTINS &amp; CONNEXIONS
              </Text>
              {personLinks.length === 0 ? (
                <Text style={[styles.emptyLinks, { color: colors.muted }]}>
                  Aucun lien enregistré pour le moment.
                </Text>
              ) : (
                <View style={styles.linksList}>
                  {personLinks.map((l) => {
                    const otherId =
                      l.person_a_id === person.id ? l.person_b_id : l.person_a_id;
                    const other = people.find((p) => p.id === otherId);
                    const lt = linkTypes.find((t) => t.id === l.link_type_id);
                    if (!other || !lt) return null;
                    return (
                      <TouchableOpacity
                        key={l.id}
                        onPress={() => {
                          onClose();
                          onSelectLink(l);
                        }}
                        style={[styles.linkRow, { backgroundColor: colors.surface }]}
                      >
                        <View style={styles.linkRowLeft}>
                          <Text style={[styles.linkOther, { color: colors.text }]}>
                            avec {other.first_name} {other.last_name}
                          </Text>
                          {Boolean(l.happened_at_label || l.happened_at) && (
                            <Text style={[styles.linkDate, { color: colors.muted }]}>
                              {l.happened_at_label || l.happened_at}
                            </Text>
                          )}
                        </View>
                        <View
                          style={[
                            styles.miniTypePill,
                            { backgroundColor: `${lt.color_hex}22` },
                          ]}
                        >
                          <Text style={[styles.miniTypeText, { color: lt.color_hex }]}>
                            {lt.label}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Footer Actions */}
            <View style={styles.actions}>
              <TouchableOpacity
                onPress={() => {
                  onClose();
                  onAddLinkForPerson(person.id);
                }}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Relier {person.first_name}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleDelete}
                style={[styles.deleteBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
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
    maxHeight: '85%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  scrollContent: { gap: 18, paddingBottom: 12 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photoWrap: { position: 'relative' },
  bigAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigAvatarImg: { width: 72, height: 72, borderRadius: 36 },
  bigInitials: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  camBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: { flex: 1, gap: 4 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fullName: { fontSize: 21, fontWeight: '800' },
  editNameBox: { gap: 6 },
  smallInput: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, fontSize: 14 },
  saveChip: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  saveChipText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  section: { gap: 8 },
  sectionTitle: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.6 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  nickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  nickText: { fontSize: 13, fontWeight: '600' },
  addNickRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  nickInput: { flex: 1, height: 40, borderRadius: 12, paddingHorizontal: 12, fontSize: 14 },
  addNickBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ratingHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ratingValue: { fontSize: 12.5, fontWeight: '800' },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
    borderRadius: 14,
  },
  starBtn: { padding: 2 },
  commentsList: { gap: 8, marginTop: 4 },
  commentCard: { borderRadius: 14, padding: 12, gap: 4 },
  commentTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  commentMetaRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  commentAuthor: { fontSize: 12.5, fontWeight: '800' },
  commentBody: { fontSize: 14, lineHeight: 20 },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statText: { fontSize: 12.5, fontWeight: '700' },
  emptyLinks: { fontSize: 13.5 },
  linksList: { gap: 8 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    gap: 8,
  },
  linkRowLeft: { flex: 1, gap: 2 },
  linkOther: { fontSize: 14, fontWeight: '700' },
  linkDate: { fontSize: 12 },
  miniTypePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  miniTypeText: { fontSize: 12, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  primaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  deleteBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
