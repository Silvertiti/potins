import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors } from '../theme';

interface Props {
  visible: boolean;
  colors: ThemeColors;
  onDone: () => void;
}

const TOTAL_STEPS = 4;

function Step1Visual({ colors }: { colors: ThemeColors }) {
  const nodeA = useRef(new Animated.Value(0)).current;
  const nodeB = useRef(new Animated.Value(0)).current;
  const lineReveal = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    nodeA.setValue(0);
    nodeB.setValue(0);
    lineReveal.setValue(0);
    drift.setValue(0);

    Animated.sequence([
      Animated.spring(nodeA, { toValue: 1, friction: 6, useNativeDriver: false }),
      Animated.spring(nodeB, { toValue: 1, friction: 6, useNativeDriver: false }),
      Animated.timing(lineReveal, {
        toValue: 1,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [nodeA, nodeB, lineReveal, drift]);

  const moveY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });

  return (
    <View style={[styles.stage, { backgroundColor: colors.surface }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: lineReveal }]}>
        <Svg width="100%" height="100%" viewBox="0 0 280 180">
          <Path
            d="M 76 92 Q 140 42 204 92"
            fill="none"
            stroke="#FF4D6D"
            strokeWidth={4.5}
            strokeLinecap="round"
          />
          <Path
            d="M 76 92 Q 140 142 204 92"
            fill="none"
            stroke="#8B5CF6"
            strokeWidth={4.5}
            strokeLinecap="round"
            strokeDasharray="9 6"
          />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[
          styles.demoCircle,
          {
            left: 38,
            top: 54,
            backgroundColor: '#FB7185',
            borderColor: colors.card,
            transform: [{ scale: nodeA }],
          },
        ]}
      >
        <Text style={styles.demoCircleTxt}>Emma</Text>
      </Animated.View>

      <Animated.View
        style={[
          styles.demoCircle,
          {
            right: 38,
            top: 54,
            backgroundColor: '#818CF8',
            borderColor: colors.card,
            transform: [{ scale: nodeB }, { translateY: moveY }],
          },
        ]}
      >
        <Text style={styles.demoCircleTxt}>Lucas</Text>
      </Animated.View>

      <View style={styles.legendRow}>
        <View style={[styles.legendDot, { backgroundColor: '#FF4D6D' }]} />
        <View style={[styles.legendDot, { backgroundColor: '#8B5CF6' }]} />
        <View style={[styles.legendDot, { backgroundColor: '#EC4899' }]} />
        <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
      </View>
    </View>
  );
}

function Step2Visual({ colors }: { colors: ThemeColors }) {
  const pulse = useRef(new Animated.Value(0)).current;
  const cardPop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    cardPop.setValue(0);
    Animated.spring(cardPop, { toValue: 1, friction: 6, delay: 160, useNativeDriver: false }).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: false }),
        Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, cardPop]);

  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] });

  return (
    <View style={[styles.stage, { backgroundColor: colors.surface }]}>
      <View style={styles.pulseCenter}>
        <Animated.View
          style={[
            styles.pulseHalo,
            {
              borderColor: '#F59E0B',
              transform: [{ scale: ringScale }],
              opacity: ringOpacity,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.miniSheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              transform: [
                {
                  translateY: cardPop.interpolate({
                    inputRange: [0, 1],
                    outputRange: [18, 0],
                  }),
                },
              ],
              opacity: cardPop,
            },
          ]}
        >
          <View style={styles.miniSheetTop}>
            <View style={[styles.miniPill, { backgroundColor: '#F59E0B22' }]}>
              <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '800' }}>Embrouille</Text>
            </View>
            <View style={styles.miniStars}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Ionicons
                  key={i}
                  name={i <= 4 ? 'star' : 'star-outline'}
                  size={12}
                  color="#F59E0B"
                />
              ))}
            </View>
          </View>
          <Text style={[styles.miniSheetTitle, { color: colors.text }]}>
            Emma &amp; Lucas · 14 nov.
          </Text>
          <Text style={[styles.miniSheetSub, { color: colors.muted }]}>
            Ajouté par Hugo · Surnoms, notes &amp; commentaires
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

function Step3Visual({ colors }: { colors: ThemeColors }) {
  const digits = ['4', '8', '2', '9', '1', '0'];
  const anims = useRef(digits.map(() => new Animated.Value(0))).current;
  const lockPop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    anims.forEach((a) => a.setValue(0));
    lockPop.setValue(0);

    Animated.sequence([
      Animated.stagger(
        90,
        anims.map((a) => Animated.spring(a, { toValue: 1, friction: 6, useNativeDriver: false }))
      ),
      Animated.spring(lockPop, { toValue: 1, friction: 5, useNativeDriver: false }),
    ]).start();
  }, [anims, lockPop]);

  return (
    <View style={[styles.stage, { backgroundColor: colors.surface, gap: 14 }]}>
      <Animated.View
        style={[
          styles.lockBadge,
          {
            backgroundColor: colors.accent,
            transform: [
              {
                scale: lockPop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.08] }),
              },
            ],
          },
        ]}
      >
        <Ionicons name="lock-open" size={24} color="#FFFFFF" />
      </Animated.View>

      <View style={styles.codeRow}>
        {digits.map((d, idx) => (
          <Animated.View
            key={idx}
            style={[
              styles.codeBox,
              {
                backgroundColor: colors.card,
                borderColor: colors.accent,
                opacity: anims[idx],
                transform: [
                  {
                    translateY: anims[idx].interpolate({
                      inputRange: [0, 1],
                      outputRange: [10, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <Text style={[styles.codeDigit, { color: colors.text }]}>{d}</Text>
          </Animated.View>
        ))}
      </View>

      <View style={styles.vaultFlowRow}>
        <Text style={[styles.flowPill, { backgroundColor: colors.card, color: colors.text }]}>
          Coffre-fort multi
        </Text>
        <Ionicons name="arrow-forward" size={16} color={colors.accent} />
        <Text style={[styles.flowPill, { backgroundColor: colors.accentSoft, color: colors.accent }]}>
          Mon Solo
        </Text>
      </View>
    </View>
  );
}

function Step4Visual({ colors }: { colors: ThemeColors }) {
  const beat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, { toValue: 1, duration: 750, useNativeDriver: false }),
        Animated.timing(beat, { toValue: 0, duration: 750, useNativeDriver: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [beat]);

  const fabScale = beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });

  return (
    <View style={[styles.stage, { backgroundColor: colors.surface }]}>
      {/* Miniature replica of the full-screen HUD */}
      <View style={[styles.phoneFrame, { backgroundColor: colors.background, borderColor: colors.border }]}>
        <View style={styles.mockTop}>
          <View style={[styles.mockCircle, { backgroundColor: colors.accent }]} />
          <View style={[styles.mockPill, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="lock-closed" size={9} color={colors.accent} />
            <Text style={[styles.mockPillTxt, { color: colors.text }]}>Coffres ▾</Text>
          </View>
          <View style={styles.mockRight}>
            <View style={[styles.mockCircle, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
              <Ionicons name="search" size={10} color={colors.text} />
            </View>
            <View style={[styles.mockCircle, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
              <Ionicons name="options" size={10} color={colors.text} />
            </View>
          </View>
        </View>

        <View style={styles.mockBottom}>
          <Animated.View
            style={[
              styles.mockFab,
              { backgroundColor: colors.accent, transform: [{ scale: fabScale }] },
            ]}
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
          </Animated.View>
          <View style={[styles.mockZoom, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="locate" size={11} color={colors.accent} />
          </View>
        </View>
      </View>
    </View>
  );
}

const STEPS = [
  {
    kicker: 'ÉTAPE 1 / 4',
    title: 'Ton arbre de potins infini',
    body: "Ajoute des personnes en ronds, déplace-les librement sur le fond infini et relie-les avec plusieurs liens colorés selon l'histoire.",
  },
  {
    kicker: 'ÉTAPE 2 / 4',
    title: 'Clique sur un lien ou un rond',
    body: "Un clic sur une couleur ouvre le potin (date, récit, auteur). Un clic sur un rond ouvre sa fiche récap : photo, surnoms, note et commentaires.",
  },
  {
    kicker: 'ÉTAPE 3 / 4',
    title: 'Coffres-forts & Espace Solo',
    body: "Rejoins tes potes avec un code à 6 chiffres dans un coffre-fort privé, et importe les meilleurs potins dans ton espace Solo personnel.",
  },
  {
    kicker: 'ÉTAPE 4 / 4',
    title: 'Tout à portée de pouce',
    body: "Bouton + en bas à gauche pour ajouter une personne ou un lien, pilule en haut pour changer de coffre-fort, et ton profil à gauche.",
  },
];

export function OnboardingTour({ visible, colors, onDone }: Props) {
  const [step, setStep] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setStep(0);
    }
  }, [visible]);

  const transitionTo = (nextStep: number) => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: false }),
      Animated.timing(slide, { toValue: -16, duration: 140, useNativeDriver: false }),
    ]).start(() => {
      setStep(nextStep);
      slide.setValue(18);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: false }),
        Animated.timing(slide, {
          toValue: 0,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]).start();
    });
  };

  const current = STEPS[step];
  const isLast = step === TOTAL_STEPS - 1;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onDone}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {/* Top bar with Skip button */}
          <View style={styles.topRow}>
            <Text style={[styles.kicker, { color: colors.accent }]}>{current.kicker}</Text>
            {!isLast && (
              <TouchableOpacity onPress={onDone} hitSlop={10}>
                <Text style={[styles.skipText, { color: colors.muted }]}>Passer</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Animated Step Visual + Copy */}
          <Animated.View
            style={[
              styles.animWrap,
              { opacity: fade, transform: [{ translateX: slide }] },
            ]}
          >
            {step === 0 && <Step1Visual colors={colors} />}
            {step === 1 && <Step2Visual colors={colors} />}
            {step === 2 && <Step3Visual colors={colors} />}
            {step === 3 && <Step4Visual colors={colors} />}

            <View style={styles.copyBox}>
              <Text style={[styles.title, { color: colors.text }]}>{current.title}</Text>
              <Text style={[styles.body, { color: colors.muted }]}>{current.body}</Text>
            </View>
          </Animated.View>

          {/* Progress Dots */}
          <View style={styles.dotsRow}>
            {STEPS.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    width: i === step ? 24 : 8,
                    backgroundColor: i === step ? colors.accent : colors.border,
                  },
                ]}
              />
            ))}
          </View>

          {/* Footer Controls */}
          <View style={styles.footerRow}>
            {step > 0 ? (
              <TouchableOpacity
                onPress={() => transitionTo(step - 1)}
                style={[styles.backBtn, { backgroundColor: colors.surface }]}
              >
                <Ionicons name="arrow-back" size={18} color={colors.text} />
              </TouchableOpacity>
            ) : (
              <View style={styles.backPlaceholder} />
            )}

            <TouchableOpacity
              onPress={() => (isLast ? onDone() : transitionTo(step + 1))}
              style={[styles.nextBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={styles.nextBtnText}>{isLast ? "C'est parti !" : 'Suivant'}</Text>
              <Ionicons
                name={isLast ? 'checkmark' : 'arrow-forward'}
                size={18}
                color="#FFFFFF"
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 17, 20, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 28,
    borderWidth: 1,
    padding: 20,
    gap: 16,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8 },
  skipText: { fontSize: 13.5, fontWeight: '700' },
  animWrap: { gap: 16 },
  stage: {
    height: 184,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  demoCircle: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoCircleTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  legendRow: {
    position: 'absolute',
    bottom: 12,
    flexDirection: 'row',
    gap: 8,
  },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  pulseCenter: { alignItems: 'center', justifyContent: 'center', width: '100%', paddingHorizontal: 18 },
  pulseHalo: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
  },
  miniSheet: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  miniSheetTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  miniPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  miniStars: { flexDirection: 'row', gap: 2 },
  miniSheetTitle: { fontSize: 14.5, fontWeight: '800' },
  miniSheetSub: { fontSize: 12 },
  lockBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeRow: { flexDirection: 'row', gap: 7 },
  codeBox: {
    width: 34,
    height: 40,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeDigit: { fontSize: 16, fontWeight: '800' },
  vaultFlowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flowPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    fontSize: 11.5,
    fontWeight: '700',
    overflow: 'hidden',
  },
  phoneFrame: {
    width: 210,
    height: 146,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 10,
    justifyContent: 'space-between',
  },
  mockTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mockRight: { flexDirection: 'row', gap: 4 },
  mockCircle: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  mockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 999,
    borderWidth: 1,
  },
  mockPillTxt: { fontSize: 10, fontWeight: '700' },
  mockBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  mockFab: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  mockZoom: {
    width: 22,
    height: 22,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyBox: { gap: 6, alignItems: 'center', paddingHorizontal: 4 },
  title: { fontSize: 19, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  dotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dot: { height: 8, borderRadius: 4 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  backPlaceholder: { width: 0 },
  nextBtn: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextBtnText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '700' },
});
