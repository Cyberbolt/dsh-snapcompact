import type { Context } from '@deepseek-ai/cordis';
import { checkSessionLog } from '@deepseek-ai/dsh-session';
import type { Session, SessionEvent, SessionHeader, SessionId } from '@deepseek-ai/dsh-session';
import {
  ArraySessionData,
  SessionDataService,
  type ReadonlySessionData,
  type SessionData,
  type SessionDataCreateOptions,
  type SessionDataReadOptions,
  type SessionDataWriteOptions,
} from '@deepseek-ai/dsh-session-data';
import { Session as SessionStoreSession } from '@deepseek-ai/dsh-session-store';
import {
  requestContextStateDefinition,
  requestHeaderStateDefinition,
} from '@deepseek-ai/dsh-session-store/src/request-header.ts';
import { toolHistoryStateDefinition } from '@deepseek-ai/dsh-session-store/src/tool-history.ts';

/**
 * In-memory Session data for tests: no persistence provider, no cold opens.
 *
 * DSH 0.4 constructs a Session from writable Session data instead of the
 * removed `Session.create` static factory. Data binds the `sessionData` service
 * that created it, so this helper supplies one service per test context.
 */
class MemorySessionDataService extends SessionDataService {
  constructor(ctx: Context) {
    super(ctx);
    // The native summarizer reads `session.toolHistory()`, which needs the
    // Store's state definition even when no Store plugin is mounted.
    this.register(toolHistoryStateDefinition);
    // DSH 0.4's pressure compaction reads the folded request header/context
    // states before it can decide whether a route has a compactable range.
    this.register(requestHeaderStateDefinition);
    this.register(requestContextStateDefinition);
  }

  protected override async createData(
    header: SessionHeader,
    options: SessionDataCreateOptions,
  ): Promise<SessionData> {
    const log = checkSessionLog(
      header.id,
      header,
      options.seed,
      options.inheritedEventCount,
      'snapshot',
    );
    return new ArraySessionData(log, this);
  }

  open(id: SessionId, options: SessionDataReadOptions): Promise<ReadonlySessionData>;
  open(id: SessionId, options: SessionDataWriteOptions): Promise<SessionData>;
  override open(
    _id: SessionId,
    _options: SessionDataReadOptions | SessionDataWriteOptions,
  ): Promise<ReadonlySessionData> {
    return Promise.reject(new Error('MemorySessionDataService does not open stored sessions.'));
  }
}

/** One in-memory data service per test context; the service key is unique per root. */
const services = new WeakMap<Context, MemorySessionDataService>();

function serviceFor(ctx: Context): MemorySessionDataService {
  let service = services.get(ctx);
  if (service === undefined) {
    service = new MemorySessionDataService(ctx);
    services.set(ctx, service);
  }
  return service;
}

/** Create a fresh live Session over in-memory data. */
export async function createSession(
  ctx: Context,
  id: SessionId,
  options?: SessionDataCreateOptions,
): Promise<Session> {
  const service = serviceFor(ctx);
  const data = await service.create(id, {}, options);
  return SessionStoreSession.fromData(data, { mode: 'create' });
}

/**
 * Reconstruct a Session from a durable log snapshot, as a resumed store would.
 *
 * Used by restore assertions; `create` validates the seed contiguously while
 * preserving the caller's header and events.
 */
export async function rehydrateSession(
  ctx: Context,
  id: SessionId,
  seed: readonly SessionEvent[],
): Promise<Session> {
  return createSession(ctx, id, { seed });
}

/**
 * Minimal sessionProjections double for tests that construct the compaction
 * engine directly instead of mounting the real projection registry.
 */
export function provideTestSessionProjections(ctx: Context): void {
  ctx.reflect.provide('sessionProjections', {
    register: async () => ({
      stateOf: () => undefined,
    }),
  });
}
