declare const Hooks: {
  once(hook: string, fn: (...args: unknown[]) => void): number;
  on(hook: string, fn: (...args: unknown[]) => void): number;
  off(hook: string, fn: (...args: unknown[]) => void): void;
};

declare const foundry: {
  utils: {
    randomID(length?: number): string;
    getProperty(obj: object, path: string): unknown;
    setProperty(obj: object, path: string, value: unknown): boolean;
  };
  applications: {
    api: {
      DialogV2: {
        wait(config: Record<string, unknown>): Promise<unknown>;
      };
    };
  };
  canvas?: {
    placeables?: {
      AmbientLight?: {
        prototype: AmbientLightPlaceable;
      };
    };
  };
};

interface CollectionLike<T> {
  contents: T[];
  get(id: string): T | undefined;
  find(predicate: (item: T) => boolean): T | undefined;
  filter(predicate: (item: T) => boolean): T[];
  [Symbol.iterator](): Iterator<T>;
}

interface UserLike {
  id: string;
  name?: string;
  isGM: boolean;
  active: boolean;
}

interface ActorDocumentLike {
  id: string;
  uuid: string;
  name: string;
}

interface TokenDocumentLike {
  id: string;
  uuid: string;
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  level?: string | null;
  elevation?: number;
  isOwner?: boolean;
  actor?: ActorDocumentLike | null;
  center?: { x: number; y: number };
  document?: TokenDocumentLike | null;
  object?: { center: { x: number; y: number } } | null;
  update?(data: Record<string, unknown>): Promise<unknown>;
}

interface AmbientLightDocumentLike {
  id: string;
  uuid: string;
  x?: number;
  y?: number;
  elevation?: number;
  levels?: unknown;
  parent?: { id: string; name?: string } | null;
  getFlag(scope: string, key: string): unknown;
  setFlag(scope: string, key: string, value: unknown): Promise<AmbientLightDocumentLike>;
  unsetFlag?(scope: string, key: string): Promise<AmbientLightDocumentLike>;
  update(data: Record<string, unknown>): Promise<AmbientLightDocumentLike | undefined>;
}

interface AmbientLightPlaceable {
  document?: AmbientLightDocumentLike;
  source?: { deactivate?: () => void; activate?: () => void };
  controlIcon?: { visible?: boolean } | null;
  _onClickRight?(event: unknown): unknown;
  _onRightDown?(event: unknown): unknown;
  isVisible?: boolean;
  refresh?(): void;
}

interface FoundryConfigApp {
  document: AmbientLightDocumentLike;
  element: HTMLElement;
}

interface GameLike {
  modules: {
    get(id: string): { active: boolean; api?: unknown } | undefined | null;
  };
  system: { id: string };
  user: UserLike;
  users: CollectionLike<UserLike>;
  scenes: CollectionLike<{
    id: string;
    lights?: CollectionLike<AmbientLightDocumentLike>;
  }>;
  canvas: {
    ready: boolean;
    stage?: {
      on?(event: string, handler: (...args: unknown[]) => void): void;
      off?(event: string, handler: (...args: unknown[]) => void): void;
    };
    scene: {
      id: string;
      lights?: CollectionLike<AmbientLightDocumentLike>;
      grid: { size: number };
    } | null;
    grid: { size: number; distance: number };
    level?: { id?: string } | null;
    inferLevelFromElevation?(elevation: number): { id?: string } | null;
    lighting?: { placeables?: AmbientLightPlaceable[] };
    perception?: { update?(flags: Record<string, boolean>): void };
    tokens: {
      controlled: Array<{
        document?: TokenDocumentLike;
        center: { x: number; y: number };
        actor: ActorDocumentLike | null;
        level?: string | null;
        elevation?: number;
      }>;
    };
  };
  i18n: {
    localize(key: string): string;
    format(key: string, data?: Record<string, unknown>): string;
  };
  socket: {
    on(event: string, handler: (data: unknown) => void): void;
    emit(event: string, data: unknown): void;
  };
  settings: {
    register(namespace: string, key: string, data: Record<string, unknown>): void;
    get(namespace: string, key: string): unknown;
  };
}

declare const game: GameLike;

declare const ui: {
  notifications: {
    info(message: string, options?: object): void;
    warn(message: string, options?: object): void;
    error(message: string, options?: object): void;
  };
};

declare const CONFIG: Record<string, unknown>;
