import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { apiClient, DEFAULT_API_URL } from '../api/client';
import { DARK_THEME, LIGHT_THEME, ThemeColors, ThemeMode } from '../theme';
import { GossipLink, GraphData, Person, UserPublic, VaultSummary, WsEvent } from '../types';
import {
  generateSixDigitCode,
  getGraphData,
  getVaultSummaries,
  loadLocalDemoState,
  LocalDemoState,
  makeLocalId,
  resetLocalDemoState,
  saveLocalDemoState,
} from './localDemoStore';

export type AppMode = 'demo' | 'api';

interface AppContextValue {
  ready: boolean;
  mode: AppMode | null;
  apiUrl: string;
  setApiUrl: (url: string) => Promise<void>;
  themeMode: ThemeMode;
  colors: ThemeColors;
  toggleTheme: () => void;
  user: UserPublic | null;
  vaults: VaultSummary[];
  activeVaultId: string | null;
  graph: GraphData | null;
  loading: boolean;
  // Auth
  enterDemoMode: () => Promise<void>;
  loginEmail: (email: string, password: string) => Promise<void>;
  registerEmail: (displayName: string, email: string, password: string) => Promise<void>;
  loginApple: (identityToken: string, displayName?: string) => Promise<void>;
  loginGoogle: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  resetDemo: () => Promise<void>;
  updateUserProfile: (input: {
    display_name?: string;
    bio?: string;
    avatar_color?: string;
  }) => Promise<void>;
  updateUserAvatar: (photoUri: string) => Promise<void>;
  removeUserAvatar: () => Promise<void>;
  // Vaults
  selectVault: (vaultId: string) => Promise<void>;
  createVault: (name: string) => Promise<VaultSummary>;
  joinVaultByCode: (code: string) => Promise<VaultSummary>;
  leaveVault: (vaultId: string) => Promise<void>;
  // People
  createPerson: (input: {
    first_name: string;
    last_name: string;
    nicknames: string[];
    photoUri?: string | null;
    pos_x: number;
    pos_y: number;
  }) => Promise<Person>;
  updatePerson: (
    personId: string,
    input: { first_name?: string; last_name?: string; nicknames?: string[]; rating?: number | null }
  ) => Promise<void>;
  addPersonComment: (personId: string, content: string) => Promise<void>;
  deletePersonComment: (personId: string, commentId: string) => Promise<void>;
  updatePersonPhoto: (personId: string, photoUri: string) => Promise<void>;
  movePerson: (personId: string, pos_x: number, pos_y: number) => Promise<void>;
  deletePerson: (personId: string) => Promise<void>;
  // Links
  createLink: (input: {
    person_a_id: string;
    person_b_id: string;
    link_type_id: string;
    happened_at?: string | null;
    happened_at_label?: string | null;
    description: string;
  }) => Promise<GossipLink>;
  deleteLink: (linkId: string) => Promise<void>;
  importLinkToSolo: (linkId: string) => Promise<void>;
  resolveMediaUrl: (url: string | null) => string | null;
  triggerHaptic: (style?: 'light' | 'medium' | 'success') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<AppMode | null>(null);
  const [apiUrl, setApiUrlState] = useState(DEFAULT_API_URL);
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [user, setUser] = useState<UserPublic | null>(null);
  const [vaults, setVaults] = useState<VaultSummary[]>([]);
  const [activeVaultId, setActiveVaultId] = useState<string | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(false);

  const demoRef = useRef<LocalDemoState | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const colors = themeMode === 'dark' ? DARK_THEME : LIGHT_THEME;

  const triggerHaptic = useCallback((style: 'light' | 'medium' | 'success' = 'light') => {
    if (Platform.OS === 'web') return;
    if (style === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (style === 'medium') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  }, []);

  const syncDemoUi = useCallback((state: LocalDemoState, targetVaultId?: string) => {
    demoRef.current = state;
    setUser(state.user);
    const list = getVaultSummaries(state);
    setVaults(list);
    const nextId =
      targetVaultId && state.vaults[targetVaultId]
        ? targetVaultId
        : state.user.solo_vault_id;
    setActiveVaultId(nextId);
    setGraph(getGraphData(state, nextId));
  }, []);

  const loadApiWorkspace = useCallback(async (preferredVaultId?: string) => {
    setLoading(true);
    try {
      const [me, vaultList] = await Promise.all([apiClient.getMe(), apiClient.listVaults()]);
      setUser(me);
      setVaults(vaultList);
      const targetId =
        preferredVaultId && vaultList.some((v) => v.id === preferredVaultId)
          ? preferredVaultId
          : me.solo_vault_id;
      setActiveVaultId(targetId);
      const g = await apiClient.getGraph(targetId);
      setGraph(g);
    } finally {
      setLoading(false);
    }
  }, []);

  // Init on app start
  useEffect(() => {
    (async () => {
      try {
        const { apiUrl: savedUrl, hasTokens } = await apiClient.init();
        setApiUrlState(savedUrl);
        if (hasTokens) {
          try {
            setMode('api');
            await loadApiWorkspace();
          } catch {
            setMode(null);
          }
        }
      } finally {
        setReady(true);
      }
    })();
  }, [loadApiWorkspace]);

  // Realtime WebSocket subscription with auto-reconnect, keepalive ping, and foreground catch-up
  const activeVaultKind = vaults.find((v) => v.id === activeVaultId)?.kind ?? null;

  useEffect(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (mode !== 'api' || !activeVaultId || activeVaultKind !== 'shared') return;

    let cancelled = false;
    let attempt = 0;
    let hasConnectedOnce = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    const clearTimers = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const refreshGraphQuietly = () => {
      apiClient
        .getGraph(activeVaultId)
        .then((g) => {
          if (!cancelled) setGraph(g);
        })
        .catch(() => {});
    };

    const scheduleReconnect = () => {
      if (cancelled || reconnectTimer) return;
      const delayMs = Math.min(10000, 1500 * Math.pow(1.6, attempt));
      attempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!cancelled) connect();
      }, delayMs);
    };

    const connect = () => {
      if (cancelled) return;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

      apiClient
        .openVaultSocket(
          activeVaultId,
          (raw) => {
            try {
              const evt = JSON.parse(raw) as WsEvent;
              if (evt.vault_id !== activeVaultId) return;
              refreshGraphQuietly();
            } catch {
              // ignore malformed event
            }
          },
          {
            onOpen: () => {
              if (cancelled) return;
              attempt = 0;
              if (hasConnectedOnce) {
                // Catch up any missed mutations while disconnected
                refreshGraphQuietly();
              }
              hasConnectedOnce = true;
              if (pingTimer) clearInterval(pingTimer);
              pingTimer = setInterval(() => {
                if (wsRef.current?.readyState === WebSocket.OPEN) {
                  try {
                    wsRef.current.send('ping');
                  } catch {
                    // close handler will schedule reconnect
                  }
                }
              }, 25000);
            },
            onClose: () => {
              if (pingTimer) {
                clearInterval(pingTimer);
                pingTimer = null;
              }
              wsRef.current = null;
              if (!cancelled) scheduleReconnect();
            },
          }
        )
        .then((sock) => {
          if (cancelled) {
            sock?.close();
          } else if (sock) {
            wsRef.current = sock;
          } else {
            scheduleReconnect();
          }
        });
    };

    connect();

    // Reconnect immediately & catch up when returning from lock screen / background / offline
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !cancelled) {
        refreshGraphQuietly();
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          attempt = 0;
          clearTimers();
          connect();
        }
      }
    });

    const handleWebResume = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      refreshGraphQuietly();
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        attempt = 0;
        clearTimers();
        connect();
      }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', handleWebResume);
      document.addEventListener('visibilitychange', handleWebResume);
    }

    return () => {
      cancelled = true;
      clearTimers();
      appStateSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', handleWebResume);
        document.removeEventListener('visibilitychange', handleWebResume);
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [mode, activeVaultId, activeVaultKind]);

  const setApiUrl = useCallback(async (url: string) => {
    await apiClient.setBaseUrl(url);
    setApiUrlState(apiClient.getBaseUrl());
  }, []);

  const toggleTheme = useCallback(() => {
    triggerHaptic('light');
    setThemeMode((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, [triggerHaptic]);

  const enterDemoMode = useCallback(async () => {
    const state = await loadLocalDemoState();
    setMode('demo');
    // Start directly on the shared vault to showcase multigraph + import-to-solo right away
    const firstShared = Object.values(state.vaults).find((v) => v.kind === 'shared');
    syncDemoUi(state, firstShared?.id || state.user.solo_vault_id);
    triggerHaptic('success');
  }, [syncDemoUi, triggerHaptic]);

  const loginEmail = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      try {
        const res = await apiClient.login(email, password);
        setMode('api');
        setUser(res.user);
        await loadApiWorkspace(res.user.solo_vault_id);
        triggerHaptic('success');
      } finally {
        setLoading(false);
      }
    },
    [loadApiWorkspace, triggerHaptic]
  );

  const registerEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      setLoading(true);
      try {
        const res = await apiClient.register(displayName, email, password);
        setMode('api');
        setUser(res.user);
        await loadApiWorkspace(res.user.solo_vault_id);
        triggerHaptic('success');
      } finally {
        setLoading(false);
      }
    },
    [loadApiWorkspace, triggerHaptic]
  );

  const loginApple = useCallback(
    async (identityToken: string, displayName?: string) => {
      setLoading(true);
      try {
        const res = await apiClient.loginApple(identityToken, displayName);
        setMode('api');
        setUser(res.user);
        await loadApiWorkspace(res.user.solo_vault_id);
        triggerHaptic('success');
      } finally {
        setLoading(false);
      }
    },
    [loadApiWorkspace, triggerHaptic]
  );

  const loginGoogle = useCallback(
    async (idToken: string) => {
      setLoading(true);
      try {
        const res = await apiClient.loginGoogle(idToken);
        setMode('api');
        setUser(res.user);
        await loadApiWorkspace(res.user.solo_vault_id);
        triggerHaptic('success');
      } finally {
        setLoading(false);
      }
    },
    [loadApiWorkspace, triggerHaptic]
  );

  const logout = useCallback(async () => {
    if (mode === 'api') {
      await apiClient.logout();
    }
    wsRef.current?.close();
    setMode(null);
    setUser(null);
    setVaults([]);
    setActiveVaultId(null);
    setGraph(null);
  }, [mode]);

  const deleteAccount = useCallback(async () => {
    if (mode === 'api') {
      await apiClient.deleteMe();
    }
    await logout();
  }, [mode, logout]);

  const resetDemo = useCallback(async () => {
    if (mode !== 'demo') return;
    const fresh = await resetLocalDemoState();
    const firstShared = Object.values(fresh.vaults).find((v) => v.kind === 'shared');
    syncDemoUi(fresh, firstShared?.id || fresh.user.solo_vault_id);
    triggerHaptic('success');
  }, [mode, syncDemoUi, triggerHaptic]);

  const updateUserProfile = useCallback(
    async (input: { display_name?: string; bio?: string; avatar_color?: string }) => {
      if (mode === 'demo' && demoRef.current) {
        const cur = demoRef.current.user;
        const nextUser: UserPublic = {
          ...cur,
          display_name: input.display_name?.trim() || cur.display_name,
          bio: input.bio !== undefined ? input.bio.trim() : cur.bio,
          avatar_color: input.avatar_color ?? cur.avatar_color ?? '#FF4D6D',
        };
        const next: LocalDemoState = { ...demoRef.current, user: nextUser };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId || nextUser.solo_vault_id);
        triggerHaptic('success');
        return;
      }
      const updated = await apiClient.updateMe(input);
      setUser(updated);
      triggerHaptic('success');
    },
    [mode, activeVaultId, syncDemoUi, triggerHaptic]
  );

  const updateUserAvatar = useCallback(
    async (photoUri: string) => {
      if (mode === 'demo' && demoRef.current) {
        const nextUser: UserPublic = { ...demoRef.current.user, avatar_url: photoUri };
        const next: LocalDemoState = { ...demoRef.current, user: nextUser };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId || nextUser.solo_vault_id);
        triggerHaptic('success');
        return;
      }
      const updated = await apiClient.uploadMyAvatar(photoUri);
      setUser(updated);
      triggerHaptic('success');
    },
    [mode, activeVaultId, syncDemoUi, triggerHaptic]
  );

  const removeUserAvatar = useCallback(async () => {
    if (mode === 'demo' && demoRef.current) {
      const nextUser: UserPublic = { ...demoRef.current.user, avatar_url: null };
      const next: LocalDemoState = { ...demoRef.current, user: nextUser };
      await saveLocalDemoState(next);
      syncDemoUi(next, activeVaultId || nextUser.solo_vault_id);
      return;
    }
    const updated = await apiClient.deleteMyAvatar();
    setUser(updated);
  }, [mode, activeVaultId, syncDemoUi]);

  const selectVault = useCallback(
    async (vaultId: string) => {
      triggerHaptic('light');
      if (mode === 'demo' && demoRef.current) {
        syncDemoUi(demoRef.current, vaultId);
        return;
      }
      if (mode === 'api') {
        setLoading(true);
        try {
          setActiveVaultId(vaultId);
          const g = await apiClient.getGraph(vaultId);
          setGraph(g);
        } finally {
          setLoading(false);
        }
      }
    },
    [mode, syncDemoUi, triggerHaptic]
  );

  const createVault = useCallback(
    async (name: string): Promise<VaultSummary> => {
      const clean = name.trim();
      if (!clean) throw new Error('Entre un nom pour ton coffre-fort.');
      if (mode === 'demo' && demoRef.current) {
        const id = makeLocalId('vault');
        const code = generateSixDigitCode();
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [id]: {
              id,
              kind: 'shared',
              name: clean,
              code,
              members: [demoRef.current.user.display_name],
              people: [],
              links: [],
            },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, id);
        triggerHaptic('success');
        return getVaultSummaries(next).find((v) => v.id === id)!;
      }
      const created = await apiClient.createVault(clean);
      await loadApiWorkspace(created.id);
      triggerHaptic('success');
      return created;
    },
    [mode, syncDemoUi, loadApiWorkspace, triggerHaptic]
  );

  const joinVaultByCode = useCallback(
    async (rawCode: string): Promise<VaultSummary> => {
      const code = rawCode.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
      if (code.length < 6) throw new Error('Le code doit contenir 6 chiffres.');

      if (mode === 'demo' && demoRef.current) {
        const found = Object.values(demoRef.current.vaults).find(
          (v) => v.kind === 'shared' && v.code?.toUpperCase() === code
        );
        if (!found) {
          throw new Error('Aucun coffre-fort trouvé avec ce code (essaie 482910 en démo).');
        }
        syncDemoUi(demoRef.current, found.id);
        triggerHaptic('success');
        return getVaultSummaries(demoRef.current).find((v) => v.id === found.id)!;
      }

      const joined = await apiClient.joinVault(code);
      await loadApiWorkspace(joined.id);
      triggerHaptic('success');
      return joined;
    },
    [mode, syncDemoUi, loadApiWorkspace, triggerHaptic]
  );

  const leaveVault = useCallback(
    async (vaultId: string) => {
      if (mode === 'demo' && demoRef.current) {
        const copy = { ...demoRef.current.vaults };
        delete copy[vaultId];
        const next: LocalDemoState = { ...demoRef.current, vaults: copy };
        await saveLocalDemoState(next);
        syncDemoUi(next, next.user.solo_vault_id);
        return;
      }
      await apiClient.leaveVault(vaultId);
      await loadApiWorkspace();
    },
    [mode, syncDemoUi, loadApiWorkspace]
  );

  const createPerson = useCallback(
    async (input: {
      first_name: string;
      last_name: string;
      nicknames: string[];
      photoUri?: string | null;
      pos_x: number;
      pos_y: number;
    }): Promise<Person> => {
      if (!activeVaultId) throw new Error('Aucun espace actif.');
      const cleanFirst = input.first_name.trim();
      if (!cleanFirst) throw new Error('Le prénom est obligatoire.');

      if (mode === 'demo' && demoRef.current) {
        const person: Person = {
          id: makeLocalId('p'),
          first_name: cleanFirst,
          last_name: input.last_name.trim(),
          nicknames: input.nicknames.map((s) => s.trim()).filter(Boolean),
          photo_url: input.photoUri || null,
          pos_x: input.pos_x,
          pos_y: input.pos_y,
        };
        const v = demoRef.current.vaults[activeVaultId];
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [activeVaultId]: { ...v, people: [...v.people, person] },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId);
        triggerHaptic('medium');
        return person;
      }

      let created = await apiClient.createPerson(activeVaultId, {
        first_name: cleanFirst,
        last_name: input.last_name.trim(),
        nicknames: input.nicknames,
        pos_x: input.pos_x,
        pos_y: input.pos_y,
      });
      if (input.photoUri) {
        created = await apiClient.uploadPersonPhoto(activeVaultId, created.id, input.photoUri);
      }
      const g = await apiClient.getGraph(activeVaultId);
      setGraph(g);
      setVaults(await apiClient.listVaults());
      triggerHaptic('medium');
      return created;
    },
    [activeVaultId, mode, syncDemoUi, triggerHaptic]
  );

  const updatePerson = useCallback(
    async (
      personId: string,
      input: { first_name?: string; last_name?: string; nicknames?: string[]; rating?: number | null }
    ) => {
      if (!activeVaultId) return;
      if (mode === 'demo' && demoRef.current) {
        const v = demoRef.current.vaults[activeVaultId];
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [activeVaultId]: {
              ...v,
              people: v.people.map((p) =>
                p.id === personId
                  ? {
                      ...p,
                      first_name: input.first_name?.trim() || p.first_name,
                      last_name: input.last_name !== undefined ? input.last_name.trim() : p.last_name,
                      nicknames: input.nicknames ?? p.nicknames,
                      rating: input.rating !== undefined ? input.rating : p.rating,
                    }
                  : p
              ),
            },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId);
        return;
      }

      await apiClient.updatePerson(activeVaultId, personId, {
        first_name: input.first_name,
        last_name: input.last_name,
        nicknames: input.nicknames,
        rating: input.rating === null ? 0 : input.rating,
      });
      setGraph(await apiClient.getGraph(activeVaultId));
    },
    [activeVaultId, mode, syncDemoUi]
  );

  const addPersonComment = useCallback(
    async (personId: string, content: string) => {
      const clean = content.trim();
      if (!activeVaultId || !clean) return;
      if (mode === 'demo' && demoRef.current) {
        const v = demoRef.current.vaults[activeVaultId];
        const newComment = {
          id: makeLocalId('c'),
          content: clean,
          author_name: demoRef.current.user.display_name,
          created_at: new Date().toISOString(),
        };
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [activeVaultId]: {
              ...v,
              people: v.people.map((p) =>
                p.id === personId
                  ? { ...p, comments: [newComment, ...(p.comments || [])] }
                  : p
              ),
            },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId);
        triggerHaptic('light');
        return;
      }

      await apiClient.addPersonComment(activeVaultId, personId, clean);
      setGraph(await apiClient.getGraph(activeVaultId));
      triggerHaptic('light');
    },
    [activeVaultId, mode, syncDemoUi, triggerHaptic]
  );

  const deletePersonComment = useCallback(
    async (personId: string, commentId: string) => {
      if (!activeVaultId) return;
      if (mode === 'demo' && demoRef.current) {
        const v = demoRef.current.vaults[activeVaultId];
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [activeVaultId]: {
              ...v,
              people: v.people.map((p) =>
                p.id === personId
                  ? { ...p, comments: (p.comments || []).filter((c) => c.id !== commentId) }
                  : p
              ),
            },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId);
        return;
      }

      await apiClient.deletePersonComment(activeVaultId, personId, commentId);
      setGraph(await apiClient.getGraph(activeVaultId));
    },
    [activeVaultId, mode, syncDemoUi]
  );

  const updatePersonPhoto = useCallback(
    async (personId: string, photoUri: string) => {
      if (!activeVaultId) return;
      if (mode === 'demo' && demoRef.current) {
        const v = demoRef.current.vaults[activeVaultId];
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [activeVaultId]: {
              ...v,
              people: v.people.map((p) => (p.id === personId ? { ...p, photo_url: photoUri } : p)),
            },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId);
        return;
      }

      await apiClient.uploadPersonPhoto(activeVaultId, personId, photoUri);
      setGraph(await apiClient.getGraph(activeVaultId));
    },
    [activeVaultId, mode, syncDemoUi]
  );

  const movePerson = useCallback(
    async (personId: string, pos_x: number, pos_y: number) => {
      if (!activeVaultId) return;
      // Optimistic local state update
      setGraph((prev) =>
        prev
          ? {
              ...prev,
              people: prev.people.map((p) =>
                p.id === personId ? { ...p, pos_x, pos_y } : p
              ),
            }
          : prev
      );

      if (mode === 'demo' && demoRef.current) {
        const v = demoRef.current.vaults[activeVaultId];
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [activeVaultId]: {
              ...v,
              people: v.people.map((p) =>
                p.id === personId ? { ...p, pos_x, pos_y } : p
              ),
            },
          },
        };
        demoRef.current = next;
        await saveLocalDemoState(next);
        return;
      }

      await apiClient.movePerson(activeVaultId, personId, pos_x, pos_y);
    },
    [activeVaultId, mode]
  );

  const deletePerson = useCallback(
    async (personId: string) => {
      if (!activeVaultId) return;
      if (mode === 'demo' && demoRef.current) {
        const v = demoRef.current.vaults[activeVaultId];
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [activeVaultId]: {
              ...v,
              people: v.people.filter((p) => p.id !== personId),
              links: v.links.filter(
                (l) => l.person_a_id !== personId && l.person_b_id !== personId
              ),
            },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId);
        return;
      }

      await apiClient.deletePerson(activeVaultId, personId);
      setGraph(await apiClient.getGraph(activeVaultId));
      setVaults(await apiClient.listVaults());
    },
    [activeVaultId, mode, syncDemoUi]
  );

  const createLink = useCallback(
    async (input: {
      person_a_id: string;
      person_b_id: string;
      link_type_id: string;
      happened_at?: string | null;
      happened_at_label?: string | null;
      description: string;
    }): Promise<GossipLink> => {
      if (!activeVaultId) throw new Error('Aucun espace actif.');
      if (input.person_a_id === input.person_b_id) {
        throw new Error('Choisis deux personnes différentes.');
      }

      if (mode === 'demo' && demoRef.current) {
        const [a, b] =
          input.person_a_id < input.person_b_id
            ? [input.person_a_id, input.person_b_id]
            : [input.person_b_id, input.person_a_id];
        const link: GossipLink = {
          id: makeLocalId('l'),
          person_a_id: a,
          person_b_id: b,
          link_type_id: input.link_type_id,
          happened_at: input.happened_at || null,
          happened_at_label: input.happened_at_label?.trim() || null,
          description: input.description.trim(),
          created_by: {
            id: demoRef.current.user.id,
            display_name: demoRef.current.user.display_name,
          },
          created_at: new Date().toISOString(),
          imported_from_vault_name: null,
          original_author_name: null,
          is_imported_in_solo: false,
        };
        const v = demoRef.current.vaults[activeVaultId];
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [activeVaultId]: { ...v, links: [link, ...v.links] },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId);
        triggerHaptic('medium');
        return link;
      }

      const created = await apiClient.createLink(activeVaultId, input);
      setGraph(await apiClient.getGraph(activeVaultId));
      setVaults(await apiClient.listVaults());
      triggerHaptic('medium');
      return created;
    },
    [activeVaultId, mode, syncDemoUi, triggerHaptic]
  );

  const deleteLink = useCallback(
    async (linkId: string) => {
      if (!activeVaultId) return;
      if (mode === 'demo' && demoRef.current) {
        const v = demoRef.current.vaults[activeVaultId];
        const next: LocalDemoState = {
          ...demoRef.current,
          vaults: {
            ...demoRef.current.vaults,
            [activeVaultId]: {
              ...v,
              links: v.links.filter((l) => l.id !== linkId),
            },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId);
        return;
      }

      await apiClient.deleteLink(activeVaultId, linkId);
      setGraph(await apiClient.getGraph(activeVaultId));
      setVaults(await apiClient.listVaults());
    },
    [activeVaultId, mode, syncDemoUi]
  );

  const importLinkToSolo = useCallback(
    async (linkId: string) => {
      if (!activeVaultId) return;
      if (mode === 'demo' && demoRef.current) {
        const state = demoRef.current;
        if (state.importedLinkIds[linkId]) return;
        const srcVault = state.vaults[activeVaultId];
        const soloVault = state.vaults[state.user.solo_vault_id];
        const srcLink = srcVault.links.find((l) => l.id === linkId);
        if (!srcLink) return;

        const nextPersonMap = { ...state.importedPersonMap };
        const soloPeople = [...soloVault.people];

        const ensurePerson = (srcId: string): string => {
          if (nextPersonMap[srcId] && soloPeople.some((p) => p.id === nextPersonMap[srcId])) {
            return nextPersonMap[srcId];
          }
          const srcP = srcVault.people.find((p) => p.id === srcId)!;
          const clonedId = makeLocalId('sp');
          soloPeople.push({ ...srcP, id: clonedId });
          nextPersonMap[srcId] = clonedId;
          return clonedId;
        };

        const soloA = ensurePerson(srcLink.person_a_id);
        const soloB = ensurePerson(srcLink.person_b_id);
        const [orderedA, orderedB] = soloA < soloB ? [soloA, soloB] : [soloB, soloA];

        const importedLink: GossipLink = {
          ...srcLink,
          id: makeLocalId('sl'),
          person_a_id: orderedA,
          person_b_id: orderedB,
          imported_from_vault_name: srcVault.name,
          original_author_name: srcLink.created_by?.display_name || null,
          is_imported_in_solo: true,
        };

        const next: LocalDemoState = {
          ...state,
          importedPersonMap: nextPersonMap,
          importedLinkIds: { ...state.importedLinkIds, [linkId]: true },
          vaults: {
            ...state.vaults,
            [soloVault.id]: {
              ...soloVault,
              people: soloPeople,
              links: [importedLink, ...soloVault.links],
            },
          },
        };
        await saveLocalDemoState(next);
        syncDemoUi(next, activeVaultId);
        triggerHaptic('success');
        return;
      }

      await apiClient.importLinkToSolo(activeVaultId, linkId);
      setGraph(await apiClient.getGraph(activeVaultId));
      setVaults(await apiClient.listVaults());
      triggerHaptic('success');
    },
    [activeVaultId, mode, syncDemoUi, triggerHaptic]
  );

  const resolveMediaUrl = useCallback(
    (url: string | null) => apiClient.resolveMediaUrl(url),
    []
  );

  return (
    <AppContext.Provider
      value={{
        ready,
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
        loading,
        enterDemoMode,
        loginEmail,
        registerEmail,
        loginApple,
        loginGoogle,
        logout,
        deleteAccount,
        resetDemo,
        updateUserProfile,
        updateUserAvatar,
        removeUserAvatar,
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
        triggerHaptic,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
