export interface UserPublic {
  id: string;
  display_name: string;
  email: string | null;
  avatar_url?: string | null;
  avatar_color?: string;
  bio?: string;
  solo_vault_id: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: UserPublic;
}

export type VaultKind = 'solo' | 'shared';

export interface VaultSummary {
  id: string;
  kind: VaultKind;
  name: string;
  code: string | null;
  role: 'owner' | 'member';
  members_count: number;
  people_count: number;
  links_count: number;
}

export interface VaultHeader {
  id: string;
  kind: VaultKind;
  name: string;
  code: string | null;
}

export interface LinkType {
  id: string;
  slug: string;
  label: string;
  color_hex: string;
  stroke_style: 'solid' | 'dashed' | 'dotted';
  icon_name: string;
  sort_order: number;
}

export interface PersonComment {
  id: string;
  content: string;
  author_name: string;
  created_at: string;
}

export interface Person {
  id: string;
  first_name: string;
  last_name: string;
  nicknames: string[];
  photo_url: string | null;
  rating?: number | null;
  comments?: PersonComment[];
  pos_x: number;
  pos_y: number;
}

export interface LinkAuthor {
  id: string;
  display_name: string;
}

export interface GossipLink {
  id: string;
  person_a_id: string;
  person_b_id: string;
  link_type_id: string;
  happened_at: string | null;
  happened_at_label: string | null;
  description: string;
  created_by: LinkAuthor | null;
  created_at: string;
  imported_from_vault_name: string | null;
  original_author_name: string | null;
  is_imported_in_solo: boolean;
}

export interface GraphData {
  vault: VaultHeader;
  link_types: LinkType[];
  people: Person[];
  links: GossipLink[];
}

export interface WsEvent {
  event:
    | 'person.created'
    | 'person.updated'
    | 'person.moved'
    | 'person.deleted'
    | 'link.created'
    | 'link.updated'
    | 'link.deleted'
    | 'member.joined'
    | 'member.left';
  vault_id: string;
  actor: { id: string; display_name: string };
  timestamp: string;
  data: unknown;
}
