import React from 'react';
import {
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { avatarColorForId, ioniconForLink, ThemeColors } from '../theme';
import { GossipLink, LinkType, Person, VaultHeader } from '../types';
import { confirmAction } from '../utils/notify';

interface Props {
  visible: boolean;
  link: GossipLink | null;
  vault: VaultHeader;
  people: Person[];
  linkTypes: LinkType[];
  colors: ThemeColors;
  resolveMediaUrl: (url: string | null) => string | null;
  onClose: () => void;
  onSelectPerson: (person: Person) => void;
  onImportToSolo: (linkId: string) => Promise<void>;
  onDelete: (linkId: string) => Promise<void>;
}

function formatDateFr(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

export function LinkDetailSheet({
  visible,
  link,
  vault,
  people,
  linkTypes,
  colors,
  resolveMediaUrl,
  onClose,
  onSelectPerson,
  onImportToSolo,
  onDelete,
}: Props) {
  if (!link) return null;

  const pA = people.find((p) => p.id === link.person_a_id);
  const pB = people.find((p) => p.id === link.person_b_id);
  const lt = linkTypes.find((t) => t.id === link.link_type_id);
  if (!pA || !pB || !lt) return null;

  const whenLabel =
    link.happened_at_label ||
    (link.happened_at ? formatDateFr(link.happened_at) : 'Date non précisée');

  const authorName = link.created_by?.display_name || link.original_author_name || 'Un membre';

  const handleDelete = () => {
    confirmAction('Supprimer ce potin ?', 'Ce lien sera retiré du graphe.', 'Supprimer', async () => {
      await onDelete(link.id);
      onClose();
    });
  };

  const renderMiniAvatar = (p: Person) => {
    const uri = resolveMediaUrl(p.photo_url);
    return (
      <TouchableOpacity
        onPress={() => {
          onClose();
          onSelectPerson(p);
        }}
        style={styles.personChip}
      >
        <View style={[styles.miniAvatar, { backgroundColor: avatarColorForId(p.id) }]}>
          {uri ? (
            <Image source={{ uri }} style={styles.miniAvatarImg} />
          ) : (
            <Text style={styles.miniInitials}>
              {(p.first_name[0] || '') + (p.last_name[0] || '')}
            </Text>
          )}
        </View>
        <Text style={[styles.personName, { color: colors.text }]}>
          {p.first_name} {p.last_name}
        </Text>
      </TouchableOpacity>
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

          {/* Header: Type pill + provenance */}
          <View style={styles.headerRow}>
            <View style={[styles.typeBadge, { backgroundColor: `${lt.color_hex}20` }]}>
              <Ionicons
                name={ioniconForLink(lt.slug) as keyof typeof Ionicons.glyphMap}
                size={15}
                color={lt.color_hex}
              />
              <Text style={[styles.typeLabel, { color: lt.color_hex }]}>{lt.label}</Text>
            </View>

            <View style={styles.headerRight}>
              <Text style={[styles.sourceTag, { color: colors.muted }]}>
                {vault.kind === 'shared'
                  ? `Coffre #${vault.code}`
                  : link.imported_from_vault_name
                  ? `Importé · ${link.imported_from_vault_name}`
                  : 'Mon Solo'}
              </Text>
              <TouchableOpacity onPress={onClose} hitSlop={10}>
                <Ionicons name="close-circle" size={24} color={colors.muted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* People involved */}
          <View style={styles.peopleRow}>
            {renderMiniAvatar(pA)}
            <Ionicons name="swap-horizontal" size={18} color={lt.color_hex} />
            {renderMiniAvatar(pB)}
          </View>

          {/* Date of the event */}
          <View style={[styles.metaRow, { backgroundColor: colors.surface }]}>
            <Ionicons name="calendar-outline" size={17} color={colors.accent} />
            <Text style={[styles.metaText, { color: colors.text }]}>
              Passé : <Text style={styles.bold}>{whenLabel}</Text>
            </Text>
          </View>

          {/* Gossip Description */}
          <View style={[styles.descBox, { backgroundColor: colors.surface }]}>
            <Text style={[styles.descText, { color: colors.text }]}>
              {link.description || 'Aucune description ajoutée pour ce potin.'}
            </Text>
          </View>

          {/* Traceability in shared vault (who added & when) */}
          <View style={styles.traceRow}>
            <Ionicons name="time-outline" size={15} color={colors.muted} />
            <Text style={[styles.traceText, { color: colors.muted }]}>
              {vault.kind === 'shared'
                ? `Ajouté par ${authorName} · le ${formatDateFr(link.created_at)}`
                : link.imported_from_vault_name
                ? `Ramené de « ${link.imported_from_vault_name} » (par ${authorName})`
                : `Ajouté dans ton solo · le ${formatDateFr(link.created_at)}`}
            </Text>
          </View>

          {/* Actions */}
          <View style={styles.actions}>
            {vault.kind === 'shared' && (
              <TouchableOpacity
                disabled={link.is_imported_in_solo}
                onPress={() => onImportToSolo(link.id)}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: link.is_imported_in_solo ? colors.surface : colors.accent,
                  },
                ]}
              >
                <Ionicons
                  name={link.is_imported_in_solo ? 'checkmark-circle' : 'download-outline'}
                  size={18}
                  color={link.is_imported_in_solo ? colors.text : '#FFFFFF'}
                />
                <Text
                  style={[
                    styles.primaryBtnText,
                    { color: link.is_imported_in_solo ? colors.text : '#FFFFFF' },
                  ]}
                >
                  {link.is_imported_in_solo
                    ? 'Déjà importé dans mon Solo'
                    : 'Importer dans mon Solo'}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={handleDelete}
              style={[styles.deleteBtn, { borderColor: colors.border }]}
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </TouchableOpacity>
          </View>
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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 34,
    gap: 14,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  typeLabel: { fontSize: 13.5, fontWeight: '700' },
  sourceTag: { fontSize: 12, fontWeight: '600' },
  peopleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  personChip: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  miniAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAvatarImg: { width: 36, height: 36, borderRadius: 18 },
  miniInitials: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  personName: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  metaText: { fontSize: 13.5 },
  bold: { fontWeight: '700' },
  descBox: { borderRadius: 16, padding: 14 },
  descText: { fontSize: 15, lineHeight: 22 },
  traceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  traceText: { fontSize: 12.5 },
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
  primaryBtnText: { fontSize: 14.5, fontWeight: '700' },
  deleteBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
