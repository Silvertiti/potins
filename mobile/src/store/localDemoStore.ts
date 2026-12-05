import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_LINK_TYPES } from '../theme';
import { GossipLink, GraphData, Person, UserPublic, VaultSummary } from '../types';

const STORAGE_KEY = 'potins_local_demo_state_v1';

export interface LocalDemoState {
  user: UserPublic;
  vaults: Record<
    string,
    {
      id: string;
      kind: 'solo' | 'shared';
      name: string;
      code: string | null;
      members: string[];
      people: Person[];
      links: GossipLink[];
    }
  >;
  // Track source_person_id -> solo_person_id and imported link IDs
  importedPersonMap: Record<string, string>;
  importedLinkIds: Record<string, boolean>;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSeedDemoState(): LocalDemoState {
  const soloId = 'vault-solo';
  const sharedId = 'vault-lycee';

  const pEmma: Person = {
    id: 'p-emma',
    first_name: 'Emma',
    last_name: 'Laurent',
    nicknames: ['Em', 'La Boss', 'Emmou'],
    photo_url: null,
    rating: 5,
    comments: [
      {
        id: 'c-1',
        content: 'Toujours au courant de tout avant tout le monde.',
        author_name: 'Léa',
        created_at: '2026-11-14T19:00:00Z',
      },
    ],
    pos_x: 95,
    pos_y: 120,
  };
  const pLucas: Person = {
    id: 'p-lucas',
    first_name: 'Lucas',
    last_name: 'Moreau',
    nicknames: ['Lulu', 'Le Fantôme'],
    photo_url: null,
    rating: 3,
    comments: [
      {
        id: 'c-2',
        content: 'Disparaît systématiquement à 2h du mat en soirée sans prévenir.',
        author_name: 'Hugo',
        created_at: '2026-11-15T12:30:00Z',
      },
    ],
    pos_x: 295,
    pos_y: 120,
  };
  const pChloe: Person = {
    id: 'p-chloe',
    first_name: 'Chloé',
    last_name: 'Bernard',
    nicknames: ['Clo', 'Chlochou'],
    photo_url: null,
    rating: 4,
    comments: [],
    pos_x: 285,
    pos_y: 310,
  };
  const pTheo: Person = {
    id: 'p-theo',
    first_name: 'Théo',
    last_name: 'Roux',
    nicknames: ['Titi'],
    photo_url: null,
    rating: 5,
    comments: [],
    pos_x: 100,
    pos_y: 310,
  };

  const sharedLinks: GossipLink[] = [
    {
      id: 'l-1',
      person_a_id: 'p-emma',
      person_b_id: 'p-lucas',
      link_type_id: 'lt-ex',
      happened_at: '2025-09-10',
      happened_at_label: 'Septembre 2025',
      description:
        'Sont restés ensemble 8 mois avant la rentrée. Officiellement en bons termes, officieusement tendu.',
      created_by: { id: 'u-lea', display_name: 'Léa' },
      created_at: '2026-11-12T18:30:00Z',
      imported_from_vault_name: null,
      original_author_name: null,
      is_imported_in_solo: true,
    },
    {
      id: 'l-2',
      person_a_id: 'p-emma',
      person_b_id: 'p-lucas',
      link_type_id: 'lt-beef',
      happened_at: '2026-11-14',
      happened_at_label: '14 novembre 2026',
      description:
        "Grosse embrouille sur le balcon pendant l'anniversaire de Chloé à cause d'une story mal interprétée.",
      created_by: { id: 'u-hugo', display_name: 'Hugo' },
      created_at: '2026-11-15T11:20:00Z',
      imported_from_vault_name: null,
      original_author_name: null,
      is_imported_in_solo: false,
    },
    {
      id: 'l-3',
      person_a_id: 'p-chloe',
      person_b_id: 'p-lucas',
      link_type_id: 'lt-hookup',
      happened_at: '2026-11-14',
      happened_at_label: '14 novembre 2026',
      description:
        "Juste après l'embrouille avec Emma... confirmé par Théo le lendemain matin.",
      created_by: { id: 'u-lea', display_name: 'Léa' },
      created_at: '2026-11-16T09:10:00Z',
      imported_from_vault_name: null,
      original_author_name: null,
      is_imported_in_solo: false,
    },
    {
      id: 'l-4',
      person_a_id: 'p-emma',
      person_b_id: 'p-theo',
      link_type_id: 'lt-duo',
      happened_at: null,
      happened_at_label: 'Depuis le lycée',
      description: 'Inséparables — Théo raconte absolument tout à Emma dans les 5 minutes.',
      created_by: { id: 'u-lea', display_name: 'Léa' },
      created_at: '2026-11-10T14:00:00Z',
      imported_from_vault_name: null,
      original_author_name: null,
      is_imported_in_solo: false,
    },
  ];

  // Solo vault starts with 1 imported gossip + 1 private solo gossip!
  const soloPeople: Person[] = [
    { ...pEmma, id: 'sp-emma' },
    { ...pLucas, id: 'sp-lucas' },
    { ...pChloe, id: 'sp-chloe' },
    { ...pTheo, id: 'sp-theo' },
  ];

  const soloLinks: GossipLink[] = [
    {
      id: 'sl-1',
      person_a_id: 'sp-emma',
      person_b_id: 'sp-lucas',
      link_type_id: 'lt-ex',
      happened_at: '2025-09-10',
      happened_at_label: 'Septembre 2025',
      description:
        'Sont restés ensemble 8 mois avant la rentrée. Officiellement en bons termes, officieusement tendu.',
      created_by: { id: 'u-demo', display_name: 'Moi' },
      created_at: '2026-11-12T18:30:00Z',
      imported_from_vault_name: 'Bande du Lycée',
      original_author_name: 'Léa',
      is_imported_in_solo: true,
    },
    {
      id: 'sl-2',
      person_a_id: 'sp-chloe',
      person_b_id: 'sp-theo',
      link_type_id: 'lt-flirt',
      happened_at: '2026-11-22',
      happened_at_label: 'Novembre 2026',
      description:
        'Note perso : ils se répondent en 2 secondes et font semblant de rien devant le groupe.',
      created_by: { id: 'u-demo', display_name: 'Moi' },
      created_at: '2026-11-22T21:15:00Z',
      imported_from_vault_name: null,
      original_author_name: null,
      is_imported_in_solo: false,
    },
  ];

  return {
    user: {
      id: 'u-demo',
      display_name: 'Moi',
      email: 'demo@potins.local',
      avatar_url: null,
      avatar_color: '#FF4D6D',
      bio: '',
      solo_vault_id: soloId,
    },
    vaults: {
      [soloId]: {
        id: soloId,
        kind: 'solo',
        name: 'Mon Solo',
        code: null,
        members: ['Moi'],
        people: soloPeople,
        links: soloLinks,
      },
      [sharedId]: {
        id: sharedId,
        kind: 'shared',
        name: 'Bande du Lycée',
        code: '482910',
        members: ['Moi', 'Léa', 'Hugo', 'Camille'],
        people: [pEmma, pLucas, pChloe, pTheo],
        links: sharedLinks,
      },
    },
    importedPersonMap: {
      'p-emma': 'sp-emma',
      'p-lucas': 'sp-lucas',
      'p-chloe': 'sp-chloe',
      'p-theo': 'sp-theo',
    },
    importedLinkIds: {
      'l-1': true,
    },
  };
}

export async function loadLocalDemoState(): Promise<LocalDemoState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as LocalDemoState;
  } catch {
    // fallback to seed
  }
  const seed = createSeedDemoState();
  await saveLocalDemoState(seed);
  return seed;
}

export async function saveLocalDemoState(state: LocalDemoState): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export async function resetLocalDemoState(): Promise<LocalDemoState> {
  const seed = createSeedDemoState();
  await saveLocalDemoState(seed);
  return seed;
}

export function getVaultSummaries(state: LocalDemoState): VaultSummary[] {
  return Object.values(state.vaults)
    .map((v) => ({
      id: v.id,
      kind: v.kind,
      name: v.name,
      code: v.code,
      role: 'owner' as const,
      members_count: v.members.length,
      people_count: v.people.length,
      links_count: v.links.length,
    }))
    .sort((a, b) => (a.kind === 'solo' ? -1 : b.kind === 'solo' ? 1 : 0));
}

export function getGraphData(state: LocalDemoState, vaultId: string): GraphData {
  const v = state.vaults[vaultId] || state.vaults[state.user.solo_vault_id];
  return {
    vault: { id: v.id, kind: v.kind, name: v.name, code: v.code },
    link_types: DEFAULT_LINK_TYPES,
    people: v.people,
    links: v.links.map((l) => ({
      ...l,
      is_imported_in_solo: v.kind === 'shared' ? Boolean(state.importedLinkIds[l.id]) : false,
    })),
  };
}

export function makeLocalId(prefix: string): string {
  return uid(prefix);
}

export function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}
