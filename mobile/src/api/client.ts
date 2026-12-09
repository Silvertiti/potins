import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  AuthResponse,
  GossipLink,
  GraphData,
  Person,
  UserPublic,
  VaultSummary,
} from '../types';

const ACCESS_KEY = 'potins_access_token';
const REFRESH_KEY = 'potins_refresh_token';
const API_URL_KEY = 'potins_api_url';

export const DEFAULT_API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://potins.51-91-56-161.sslip.io';

async function saveSecret(key: string, value: string | null) {
  if (Platform.OS === 'web') {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return;
  }
  if (value === null) await SecureStore.deleteItemAsync(key);
  else await SecureStore.setItemAsync(key, value);
}

async function readSecret(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

class SovereignApiClient {
  private baseUrl: string = DEFAULT_API_URL;
  private accessToken: string | null = null;
  private refreshToken: string | null = null;

  async init(): Promise<{ apiUrl: string; hasTokens: boolean }> {
    const [savedUrl, access, refresh] = await Promise.all([
      readSecret(API_URL_KEY),
      readSecret(ACCESS_KEY),
      readSecret(REFRESH_KEY),
    ]);
    if (savedUrl) this.baseUrl = savedUrl;
    this.accessToken = access;
    this.refreshToken = refresh;
    return { apiUrl: this.baseUrl, hasTokens: Boolean(access || refresh) };
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  async setBaseUrl(url: string) {
    const clean = url.trim().replace(/\/+$/, '');
    this.baseUrl = clean || DEFAULT_API_URL;
    await saveSecret(API_URL_KEY, this.baseUrl);
  }

  async setTokens(access: string | null, refresh: string | null) {
    this.accessToken = access;
    this.refreshToken = refresh;
    await Promise.all([
      saveSecret(ACCESS_KEY, access),
      saveSecret(REFRESH_KEY, refresh),
    ]);
  }

  resolveMediaUrl(relativePath: string | null): string | null {
    if (!relativePath) return null;
    if (
      relativePath.startsWith('http') ||
      relativePath.startsWith('file://') ||
      relativePath.startsWith('data:') ||
      relativePath.startsWith('blob:')
    ) {
      return relativePath;
    }
    const base = `${this.baseUrl}${relativePath}`;
    if (this.accessToken) {
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}token=${encodeURIComponent(this.accessToken)}`;
    }
    return base;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {},
    allowRefresh = true
  ): Promise<T> {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string> | undefined),
    };
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.accessToken) {
      headers.Authorization = `Bearer ${this.accessToken}`;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers,
    });

    if (res.status === 401 && allowRefresh && this.refreshToken) {
      const refreshed = await this.tryRefresh();
      if (refreshed) {
        return this.request<T>(path, options, false);
      }
    }

    if (res.status === 204) {
      return undefined as T;
    }

    const text = await res.text();
    const parsed = text ? JSON.parse(text) : null;

    if (!res.ok) {
      const errObj = parsed?.error;
      throw new ApiError(
        res.status,
        errObj?.code || 'REQUEST_FAILED',
        errObj?.message || `Erreur serveur (${res.status})`
      );
    }

    return parsed as T;
  }

  private async tryRefresh(): Promise<boolean> {
    if (!this.refreshToken) return false;
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: this.refreshToken }),
      });
      if (!res.ok) {
        await this.setTokens(null, null);
        return false;
      }
      const data: AuthResponse = await res.json();
      await this.setTokens(data.access_token, data.refresh_token);
      return true;
    } catch {
      return false;
    }
  }

  // === Auth ===
  async register(displayName: string, email: string, password: string): Promise<AuthResponse> {
    const data = await this.request<AuthResponse>(
      '/api/v1/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ display_name: displayName, email, password }),
      },
      false
    );
    await this.setTokens(data.access_token, data.refresh_token);
    return data;
  }

  async login(email: string, password: string): Promise<AuthResponse> {
    const data = await this.request<AuthResponse>(
      '/api/v1/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
      false
    );
    await this.setTokens(data.access_token, data.refresh_token);
    return data;
  }

  async loginApple(identityToken: string, displayName?: string): Promise<AuthResponse> {
    const data = await this.request<AuthResponse>(
      '/api/v1/auth/apple',
      {
        method: 'POST',
        body: JSON.stringify({
          identity_token: identityToken,
          display_name: displayName || null,
        }),
      },
      false
    );
    await this.setTokens(data.access_token, data.refresh_token);
    return data;
  }

  async loginGoogle(idToken: string): Promise<AuthResponse> {
    const data = await this.request<AuthResponse>(
      '/api/v1/auth/google',
      { method: 'POST', body: JSON.stringify({ id_token: idToken }) },
      false
    );
    await this.setTokens(data.access_token, data.refresh_token);
    return data;
  }

  async logout(): Promise<void> {
    if (this.refreshToken) {
      try {
        await this.request('/api/v1/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refresh_token: this.refreshToken }),
        });
      } catch {
        // ignore network errors on logout
      }
    }
    await this.setTokens(null, null);
  }

  async getMe(): Promise<UserPublic> {
    return this.request<UserPublic>('/api/v1/me');
  }

  async updateMe(payload: {
    display_name?: string;
    bio?: string;
    avatar_color?: string;
  }): Promise<UserPublic> {
    return this.request<UserPublic>('/api/v1/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async uploadMyAvatar(fileUri: string): Promise<UserPublic> {
    const form = new FormData();
    if (Platform.OS === 'web') {
      const blob = await (await fetch(fileUri)).blob();
      form.append('photo', blob, 'avatar.jpg');
    } else {
      form.append('photo', {
        uri: fileUri,
        name: 'avatar.jpg',
        type: 'image/jpeg',
      } as unknown as Blob);
    }
    return this.request<UserPublic>('/api/v1/me/avatar', {
      method: 'PUT',
      body: form,
    });
  }

  async deleteMyAvatar(): Promise<UserPublic> {
    return this.request<UserPublic>('/api/v1/me/avatar', {
      method: 'DELETE',
    });
  }

  async deleteMe(): Promise<void> {
    await this.request('/api/v1/me', { method: 'DELETE' });
    await this.setTokens(null, null);
  }

  // === Vaults ===
  async listVaults(): Promise<VaultSummary[]> {
    return this.request<VaultSummary[]>('/api/v1/vaults');
  }

  async createVault(name: string): Promise<VaultSummary> {
    return this.request<VaultSummary>('/api/v1/vaults', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  }

  async joinVault(code: string): Promise<VaultSummary> {
    return this.request<VaultSummary>('/api/v1/vaults/join', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }

  async leaveVault(vaultId: string): Promise<void> {
    await this.request(`/api/v1/vaults/${vaultId}/leave`, { method: 'POST' });
  }

  // === Graph & People ===
  async getGraph(vaultId: string): Promise<GraphData> {
    return this.request<GraphData>(`/api/v1/vaults/${vaultId}/graph`);
  }

  async createPerson(
    vaultId: string,
    payload: {
      first_name: string;
      last_name: string;
      nicknames: string[];
      pos_x: number;
      pos_y: number;
    }
  ): Promise<Person> {
    return this.request<Person>(`/api/v1/vaults/${vaultId}/people`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updatePerson(
    vaultId: string,
    personId: string,
    payload: { first_name?: string; last_name?: string; nicknames?: string[]; rating?: number }
  ): Promise<Person> {
    return this.request<Person>(`/api/v1/vaults/${vaultId}/people/${personId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async addPersonComment(
    vaultId: string,
    personId: string,
    content: string
  ): Promise<Person> {
    return this.request<Person>(`/api/v1/vaults/${vaultId}/people/${personId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  }

  async deletePersonComment(
    vaultId: string,
    personId: string,
    commentId: string
  ): Promise<Person> {
    return this.request<Person>(
      `/api/v1/vaults/${vaultId}/people/${personId}/comments/${commentId}`,
      { method: 'DELETE' }
    );
  }

  async movePerson(vaultId: string, personId: string, pos_x: number, pos_y: number): Promise<void> {
    await this.request(`/api/v1/vaults/${vaultId}/people/${personId}/position`, {
      method: 'PATCH',
      body: JSON.stringify({ pos_x, pos_y }),
    });
  }

  async uploadPersonPhoto(vaultId: string, personId: string, fileUri: string): Promise<Person> {
    const form = new FormData();
    if (Platform.OS === 'web') {
      const blob = await (await fetch(fileUri)).blob();
      form.append('photo', blob, 'avatar.jpg');
    } else {
      form.append('photo', {
        uri: fileUri,
        name: 'avatar.jpg',
        type: 'image/jpeg',
      } as unknown as Blob);
    }
    return this.request<Person>(`/api/v1/vaults/${vaultId}/people/${personId}/photo`, {
      method: 'PUT',
      body: form,
    });
  }

  async deletePerson(vaultId: string, personId: string): Promise<void> {
    await this.request(`/api/v1/vaults/${vaultId}/people/${personId}`, { method: 'DELETE' });
  }

  // === Links & Import ===
  async createLink(
    vaultId: string,
    payload: {
      person_a_id: string;
      person_b_id: string;
      link_type_id: string;
      happened_at?: string | null;
      happened_at_label?: string | null;
      description: string;
    }
  ): Promise<GossipLink> {
    return this.request<GossipLink>(`/api/v1/vaults/${vaultId}/links`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteLink(vaultId: string, linkId: string): Promise<void> {
    await this.request(`/api/v1/vaults/${vaultId}/links/${linkId}`, { method: 'DELETE' });
  }

  async importLinkToSolo(vaultId: string, linkId: string): Promise<void> {
    await this.request(`/api/v1/vaults/${vaultId}/links/${linkId}/import-to-solo`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  // === WebSocket Ticket ===
  async openVaultSocket(
    vaultId: string,
    onMessage: (raw: string) => void,
    handlers?: { onOpen?: () => void; onClose?: () => void }
  ): Promise<WebSocket | null> {
    try {
      const { ticket } = await this.request<{ ticket: string }>('/api/v1/ws/ticket', {
        method: 'POST',
      });
      const wsBase = this.baseUrl.replace(/^http/, 'ws');
      const socket = new WebSocket(`${wsBase}/api/v1/ws/vaults/${vaultId}?ticket=${encodeURIComponent(ticket)}`);
      socket.onopen = () => {
        handlers?.onOpen?.();
      };
      socket.onmessage = (evt) => {
        if (typeof evt.data === 'string') onMessage(evt.data);
      };
      socket.onerror = () => {
        try {
          socket.close();
        } catch {
          // ignore
        }
      };
      socket.onclose = () => {
        handlers?.onClose?.();
      };
      return socket;
    } catch {
      return null;
    }
  }
}

export const apiClient = new SovereignApiClient();
