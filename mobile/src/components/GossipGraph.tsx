import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { avatarColorForId, ThemeColors } from '../theme';
import { GossipLink, LinkType, Person, VaultHeader } from '../types';

const NODE_RADIUS = 38;
const BASE_GRID_STEP = 24;

interface Props {
  vault: VaultHeader;
  userInitial: string;
  userAvatarUrl: string | null;
  userAvatarColor: string;
  people: Person[];
  links: GossipLink[];
  linkTypes: LinkType[];
  colors: ThemeColors;
  selectedLinkId: string | null;
  selectedPersonId: string | null;
  resolveMediaUrl: (url: string | null) => string | null;
  onPressVaultPill: () => void;
  onPressSearch: () => void;
  onPressProfile: () => void;
  onSelectLink: (link: GossipLink) => void;
  onSelectPerson: (person: Person) => void;
  onMovePerson: (personId: string, x: number, y: number) => void;
}

interface DraggableNodeProps {
  person: Person;
  selected: boolean;
  pan: { x: number; y: number };
  scale: number;
  colors: ThemeColors;
  photoUrl: string | null;
  draggingNodeRef: React.MutableRefObject<boolean>;
  onDragPreview: (id: string, x: number, y: number) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
  onPress: (person: Person) => void;
}

function DraggableNode({
  person,
  selected,
  pan,
  scale,
  colors,
  photoUrl,
  draggingNodeRef,
  onDragPreview,
  onDragEnd,
  onPress,
}: DraggableNodeProps) {
  const [isDragging, setIsDragging] = useState(false);

  // Store dynamic props in refs so PanResponder is NEVER recreated mid-drag
  const personRef = useRef(person);
  personRef.current = person;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const previewRef = useRef(onDragPreview);
  previewRef.current = onDragPreview;
  const endRef = useRef(onDragEnd);
  endRef.current = onDragEnd;
  const pressRef = useRef(onPress);
  pressRef.current = onPress;

  const dragStartRef = useRef({ x: person.pos_x, y: person.pos_y, moved: false });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          draggingNodeRef.current = true;
          dragStartRef.current = {
            x: personRef.current.pos_x,
            y: personRef.current.pos_y,
            moved: false,
          };
        },
        onPanResponderMove: (_, g) => {
          if (!dragStartRef.current.moved && (Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5)) {
            dragStartRef.current.moved = true;
            setIsDragging(true);
          }
          if (dragStartRef.current.moved) {
            const nx = dragStartRef.current.x + g.dx / scaleRef.current;
            const ny = dragStartRef.current.y + g.dy / scaleRef.current;
            previewRef.current(personRef.current.id, nx, ny);
          }
        },
        onPanResponderRelease: (_, g) => {
          draggingNodeRef.current = false;
          setIsDragging(false);
          if (!dragStartRef.current.moved) {
            pressRef.current(personRef.current);
          } else {
            const nx = dragStartRef.current.x + g.dx / scaleRef.current;
            const ny = dragStartRef.current.y + g.dy / scaleRef.current;
            endRef.current(personRef.current.id, nx, ny);
          }
        },
        onPanResponderTerminate: () => {
          draggingNodeRef.current = false;
          setIsDragging(false);
        },
      }),
    [draggingNodeRef]
  );

  const bg = avatarColorForId(person.id);
  const screenX = pan.x + person.pos_x * scale;
  const screenY = pan.y + person.pos_y * scale;
  const activeScale = isDragging ? scale * 1.07 : scale;

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        styles.nodeContainer,
        {
          left: screenX - NODE_RADIUS,
          top: screenY - NODE_RADIUS,
          zIndex: isDragging ? 30 : 10,
          transform: [{ scale: activeScale }],
        },
        Platform.OS === 'web'
          ? ({ cursor: isDragging ? 'grabbing' : 'grab', userSelect: 'none' } as object)
          : undefined,
      ]}
    >
      <View
        style={[
          styles.avatarRing,
          {
            borderColor: isDragging || selected ? colors.accent : colors.card,
            backgroundColor: bg,
            shadowColor: '#000',
            shadowOpacity: isDragging ? 0.28 : 0.16,
          },
        ]}
      >
        <View style={styles.circleClip}>
          {photoUrl ? (
            <>
              <Image source={{ uri: photoUrl }} style={styles.avatarImg} />
              <View style={styles.photoNameOverlay}>
                <Text numberOfLines={1} style={styles.photoNameText}>
                  {person.first_name}
                </Text>
              </View>
            </>
          ) : (
            <View style={styles.textInsideCircle}>
              <Text numberOfLines={1} style={styles.insideFirstName}>
                {person.first_name}
              </Text>
              {person.last_name.trim().length > 0 && (
                <Text numberOfLines={1} style={styles.insideLastName}>
                  {person.last_name}
                </Text>
              )}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

export function GossipGraph({
  vault,
  userInitial,
  userAvatarUrl,
  userAvatarColor,
  people,
  links,
  linkTypes,
  colors,
  selectedLinkId,
  selectedPersonId,
  resolveMediaUrl,
  onPressVaultPill,
  onPressSearch,
  onPressProfile,
  onSelectLink,
  onSelectPerson,
  onMovePerson,
}: Props) {
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [viewportSize, setViewportSize] = useState({ width: 400, height: 700 });
  const [dragOverrides, setDragOverrides] = useState<Record<string, { x: number; y: number }>>({});

  const draggingNodeRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const panRef = useRef(pan);
  panRef.current = pan;

  const canvasPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) =>
          !draggingNodeRef.current && (Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5),
        onPanResponderGrant: () => {
          panStartRef.current = { x: panRef.current.x, y: panRef.current.y };
        },
        onPanResponderMove: (_, g) => {
          if (draggingNodeRef.current) return;
          setPan({
            x: panStartRef.current.x + g.dx,
            y: panStartRef.current.y + g.dy,
          });
        },
      }),
    []
  );

  const renderedPeople = useMemo(
    () =>
      people.map((p) => {
        const ov = dragOverrides[p.id];
        return ov ? { ...p, pos_x: ov.x, pos_y: ov.y } : p;
      }),
    [people, dragOverrides]
  );

  const peopleById = useMemo(() => {
    const map = new Map<string, Person>();
    renderedPeople.forEach((p) => map.set(p.id, p));
    return map;
  }, [renderedPeople]);

  const typeById = useMemo(() => {
    const map = new Map<string, LinkType>();
    linkTypes.forEach((t) => map.set(t.id, t));
    return map;
  }, [linkTypes]);

  const visibleLinks = useMemo(
    () =>
      activeFilter === 'all'
        ? links
        : links.filter((l) => l.link_type_id === activeFilter),
    [links, activeFilter]
  );

  const edgeLayouts = useMemo(() => {
    const pairGroups = new Map<string, GossipLink[]>();
    for (const l of visibleLinks) {
      const key =
        l.person_a_id < l.person_b_id
          ? `${l.person_a_id}|${l.person_b_id}`
          : `${l.person_b_id}|${l.person_a_id}`;
      const list = pairGroups.get(key) || [];
      list.push(l);
      pairGroups.set(key, list);
    }

    const result: Array<{
      link: GossipLink;
      lt: LinkType;
      d: string;
      dash?: string;
    }> = [];

    pairGroups.forEach((group) => {
      const n = group.length;
      group.forEach((link, idx) => {
        const p1 = peopleById.get(link.person_a_id);
        const p2 = peopleById.get(link.person_b_id);
        const lt = typeById.get(link.link_type_id);
        if (!p1 || !p2 || !lt) return;

        const x1 = pan.x + p1.pos_x * scale;
        const y1 = pan.y + p1.pos_y * scale;
        const x2 = pan.x + p2.pos_x * scale;
        const y2 = pan.y + p2.pos_y * scale;

        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;

        const curveOffset = n === 1 ? 0 : (idx - (n - 1) / 2) * 44 * scale;
        const cx = mx + nx * curveOffset;
        const cy = my + ny * curveOffset;
        const d = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;

        const dash =
          lt.stroke_style === 'dashed'
            ? `${9 * scale} ${6 * scale}`
            : lt.stroke_style === 'dotted'
            ? `${3 * scale} ${6 * scale}`
            : undefined;

        result.push({ link, lt, d, dash });
      });
    });

    return result;
  }, [visibleLinks, peopleById, typeById, pan, scale]);

  const handleDragPreview = useCallback((id: string, x: number, y: number) => {
    setDragOverrides((prev) => ({ ...prev, [id]: { x, y } }));
  }, []);

  const handleDragEnd = useCallback(
    (id: string, x: number, y: number) => {
      setDragOverrides((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      onMovePerson(id, Math.round(x), Math.round(y));
    },
    [onMovePerson]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setViewportSize({ width, height });
    }
  };

  const handleRecenter = () => {
    setScale(1);
    if (people.length === 0) {
      setPan({ x: 0, y: 0 });
      return;
    }
    const avgX = people.reduce((acc, p) => acc + p.pos_x, 0) / people.length;
    const avgY = people.reduce((acc, p) => acc + p.pos_y, 0) / people.length;
    setPan({
      x: Math.round(viewportSize.width / 2 - avgX),
      y: Math.round(viewportSize.height / 2 - avgY),
    });
  };

  const activeFilterType = useMemo(
    () => (activeFilter === 'all' ? null : linkTypes.find((t) => t.id === activeFilter) || null),
    [activeFilter, linkTypes]
  );

  const gridStep = Math.max(10, BASE_GRID_STEP * scale);
  const gridOffX = ((pan.x % gridStep) + gridStep) % gridStep;
  const gridOffY = ((pan.y % gridStep) + gridStep) % gridStep;
  const dotRadius = Math.max(0.9, Math.min(2.2, 1.3 * scale));

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.viewport,
          Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : undefined,
        ]}
        onLayout={handleLayout}
        {...canvasPanResponder.panHandlers}
      >
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <Pattern
              id="infinite-dots"
              x={gridOffX}
              y={gridOffY}
              width={gridStep}
              height={gridStep}
              patternUnits="userSpaceOnUse"
            >
              <Circle cx={gridStep / 2} cy={gridStep / 2} r={dotRadius} fill={colors.dotGrid} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#infinite-dots)" />

          {edgeLayouts.map(({ link, lt, d, dash }) => {
            const isSel = selectedLinkId === link.id;
            return (
              <G key={link.id} onPress={() => onSelectLink(link)}>
                <Path d={d} fill="none" stroke="transparent" strokeWidth={28} />
                <Path
                  d={d}
                  fill="none"
                  stroke={lt.color_hex}
                  strokeWidth={(isSel ? 6 : 4) * Math.max(0.75, scale)}
                  strokeLinecap="round"
                  strokeDasharray={dash}
                  opacity={isSel ? 1 : 0.92}
                />
              </G>
            );
          })}
        </Svg>

        {people.length === 0 ? (
          <View pointerEvents="none" style={styles.emptyState}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="people" size={30} color={colors.accent} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              Ton arbre est encore vide
            </Text>
            <Text style={[styles.emptySub, { color: colors.muted }]}>
              Appuie sur le bouton + en bas pour ajouter ta première personne puis relier tes potins.
            </Text>
          </View>
        ) : (
          renderedPeople.map((person) => (
            <DraggableNode
              key={person.id}
              person={person}
              selected={selectedPersonId === person.id}
              pan={pan}
              scale={scale}
              colors={colors}
              photoUrl={resolveMediaUrl(person.photo_url)}
              draggingNodeRef={draggingNodeRef}
              onDragPreview={handleDragPreview}
              onDragEnd={handleDragEnd}
              onPress={onSelectPerson}
            />
          ))
        )}

        {/* Minimalist Floating Top Overlay (Profile · Vault Pill · Search & Filter) */}
        <View pointerEvents="box-none" style={styles.floatingTopWrap}>
          <View pointerEvents="box-none" style={styles.floatingTopRow}>
            {/* Left Floating Profile Button (always solid opaque: PP or custom color initial) */}
            <TouchableOpacity
              onPress={onPressProfile}
              activeOpacity={0.85}
              style={[
                styles.iconCircleBtn,
                {
                  backgroundColor: userAvatarColor || colors.accent,
                  borderColor: userAvatarUrl ? (userAvatarColor || colors.accent) : colors.card,
                  borderWidth: 2,
                  overflow: 'hidden',
                },
              ]}
            >
              {userAvatarUrl ? (
                <Image source={{ uri: userAvatarUrl }} style={styles.profileBtnImg} />
              ) : (
                <Text style={styles.profileBtnInitial}>{userInitial}</Text>
              )}
            </TouchableOpacity>

            {/* Center Vault Switcher Pill */}
            <TouchableOpacity
              onPress={onPressVaultPill}
              activeOpacity={0.85}
              style={[
                styles.vaultPill,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Ionicons
                name={vault.kind === 'solo' ? 'person' : 'lock-closed'}
                size={13}
                color={vault.kind === 'solo' ? colors.text : colors.accent}
              />
              <Text numberOfLines={1} style={[styles.vaultPillText, { color: colors.text }]}>
                {vault.name}
              </Text>
              <Ionicons name="chevron-down" size={14} color={colors.muted} />
            </TouchableOpacity>

            {/* Right Floating Search + Filter Buttons */}
            <View style={styles.rightBtnGroup}>
              <TouchableOpacity
                onPress={onPressSearch}
                activeOpacity={0.85}
                style={[
                  styles.iconCircleBtn,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons name="search-outline" size={18} color={colors.text} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowFilters((v) => !v)}
                activeOpacity={0.85}
                style={[
                  styles.iconCircleBtn,
                  {
                    backgroundColor: showFilters || activeFilterType ? colors.text : colors.card,
                    borderColor: showFilters || activeFilterType ? colors.text : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="options-outline"
                  size={18}
                  color={showFilters || activeFilterType ? colors.background : colors.text}
                />
                {activeFilterType && (
                  <View
                    style={[
                      styles.activeFilterDot,
                      { backgroundColor: activeFilterType.color_hex, borderColor: colors.card },
                    ]}
                  />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {showFilters && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterContent}
              style={styles.floatingFilterStrip}
            >
              <TouchableOpacity
                onPress={() => {
                  setActiveFilter('all');
                  setShowFilters(false);
                }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: activeFilter === 'all' ? colors.accent : colors.card,
                    borderColor: activeFilter === 'all' ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: activeFilter === 'all' ? '#FFFFFF' : colors.text },
                  ]}
                >
                  Tous ({links.length})
                </Text>
              </TouchableOpacity>
              {linkTypes.map((lt) => {
                const active = activeFilter === lt.id;
                return (
                  <TouchableOpacity
                    key={lt.id}
                    onPress={() => {
                      setActiveFilter(active ? 'all' : lt.id);
                      setShowFilters(false);
                    }}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? lt.color_hex : colors.card,
                        borderColor: active ? lt.color_hex : colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.filterDot,
                        { backgroundColor: active ? '#FFFFFF' : lt.color_hex },
                      ]}
                    />
                    <Text
                      style={[
                        styles.filterText,
                        { color: active ? '#FFFFFF' : colors.text },
                      ]}
                    >
                      {lt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Zoom & Recenter Controls */}
        <View
          style={[
            styles.zoomBar,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <TouchableOpacity
            onPress={() => setScale((s) => Math.min(1.8, Number((s + 0.15).toFixed(2))))}
            style={styles.zoomBtn}
          >
            <Ionicons name="add" size={18} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
            style={styles.zoomBtn}
          >
            <Ionicons name="remove" size={18} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleRecenter} style={styles.zoomBtn}>
            <Ionicons name="locate" size={17} color={colors.accent} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  floatingTopWrap: {
    position: 'absolute',
    top: 12,
    left: 0,
    right: 0,
    zIndex: 40,
    gap: 10,
  },
  floatingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    gap: 8,
  },
  rightBtnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vaultPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 15,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 210,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  vaultPillText: { fontSize: 14.5, fontWeight: '700' },
  iconCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  profileBtnInitial: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  profileBtnImg: {
    width: '100%',
    height: '100%',
  },
  activeFilterDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  floatingFilterStrip: { maxHeight: 40 },
  filterContent: { paddingHorizontal: 14, gap: 8, alignItems: 'center' },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  filterDot: { width: 8, height: 8, borderRadius: 4 },
  filterText: { fontSize: 12.5, fontWeight: '600' },
  viewport: { flex: 1, overflow: 'hidden' },
  nodeContainer: {
    position: 'absolute',
    width: NODE_RADIUS * 2,
    height: NODE_RADIUS * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRing: {
    width: NODE_RADIUS * 2,
    height: NODE_RADIUS * 2,
    borderRadius: NODE_RADIUS,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 4,
  },
  circleClip: {
    width: NODE_RADIUS * 2 - 6,
    height: NODE_RADIUS * 2 - 6,
    borderRadius: NODE_RADIUS,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  photoNameOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(17, 17, 20, 0.65)',
    paddingVertical: 4,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  photoNameText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  textInsideCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    gap: 1,
  },
  insideFirstName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  insideLastName: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  zoomBar: {
    position: 'absolute',
    right: 14,
    bottom: 16,
    zIndex: 40,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  zoomBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 10,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  emptySub: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
});
