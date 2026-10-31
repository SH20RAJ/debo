import { generateUlid, TenantMismatchError, UnauthorizedError } from '@debo/types';
import type { TenantContext } from '@debo/types';
import { ActionConnector, ConnectionRecord, ExecuteActionResult, SyncConnector } from './types';

function cloneConnectionRecord(record: ConnectionRecord): ConnectionRecord {
  return {
    ...record,
    scopesGranted: [...record.scopesGranted],
  };
}

export class ConnectorRegistry {
  private actionConnectors = new Map<string, ActionConnector>();
  private syncConnectors = new Map<string, SyncConnector>();
  private connections = new Map<string, ConnectionRecord>();

  registerActionConnector(connector: ActionConnector): void {
    this.actionConnectors.set(connector.slug, connector);
  }

  registerSyncConnector(connector: SyncConnector): void {
    this.syncConnectors.set(connector.slug, connector);
  }

  getActionConnector(slug: string): ActionConnector | undefined {
    return this.actionConnectors.get(slug);
  }

  getSyncConnector(slug: string): SyncConnector | undefined {
    return this.syncConnectors.get(slug);
  }

  createConnection(
    context: TenantContext,
    params: {
      connectorSlug: string;
      externalAccountId: string;
      scopesGranted?: string[];
    },
  ): ConnectionRecord {
    if (
      !context.workspaceId?.trim() ||
      context.workspaceId !== context.workspaceId.trim() ||
      !context.userId?.trim() ||
      context.userId !== context.userId.trim()
    ) {
      throw new UnauthorizedError('Canonical workspaceId and userId are required to create a connection');
    }
    if (!params.connectorSlug.trim() || params.connectorSlug !== params.connectorSlug.trim()) {
      throw new Error('connectorSlug must be a non-empty canonical identifier');
    }
    if (!params.externalAccountId.trim() || params.externalAccountId !== params.externalAccountId.trim()) {
      throw new Error('externalAccountId must be a non-empty canonical provider identifier');
    }

    const id = generateUlid('con_');
    const record: ConnectionRecord = {
      id,
      workspaceId: context.workspaceId,
      userId: context.userId,
      connectorSlug: params.connectorSlug,
      externalAccountId: params.externalAccountId,
      status: 'CONNECTED',
      scopesGranted: params.scopesGranted ?? [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.connections.set(id, cloneConnectionRecord(record));
    return cloneConnectionRecord(record);
  }

  private requireConnection(context: TenantContext, connectionId: string): ConnectionRecord {
    const conn = this.connections.get(connectionId);
    if (!conn) {
      throw new Error(`Connection '${connectionId}' not found`);
    }

    if (conn.workspaceId !== context.workspaceId) {
      throw new TenantMismatchError(conn.workspaceId, context.workspaceId);
    }

    if (!context.userId || conn.userId !== context.userId) {
      throw new UnauthorizedError('Cross-user connection access is not permitted in the same workspace');
    }

    return conn;
  }

  getConnection(context: TenantContext, connectionId: string): ConnectionRecord {
    return cloneConnectionRecord(this.requireConnection(context, connectionId));
  }

  disconnect(context: TenantContext, connectionId: string): ConnectionRecord {
    const conn = this.requireConnection(context, connectionId);
    const updated: ConnectionRecord = {
      ...conn,
      status: 'REVOKED',
      updatedAt: new Date().toISOString(),
    };
    this.connections.set(connectionId, updated);
    return cloneConnectionRecord(updated);
  }

  async executeAction(params: {
    context: TenantContext;
    connectionId: string;
    toolName: string;
    parameters: Record<string, unknown>;
    approvalId?: string;
  }): Promise<ExecuteActionResult> {
    const conn = this.requireConnection(params.context, params.connectionId);
    if (typeof conn.externalAccountId !== 'string' || !conn.externalAccountId.trim() || conn.externalAccountId !== conn.externalAccountId.trim()) {
      throw new Error('Canonical provider externalAccountId is missing or invalid; refusing provider dispatch.');
    }
    if (conn.status !== 'CONNECTED') {
      return {
        success: false,
        errorMessage: `Connection '${params.connectionId}' is ${conn.status}, cannot execute action`,
      };
    }

    const connector = this.actionConnectors.get(conn.connectorSlug);
    if (!connector) {
      return {
        success: false,
        errorMessage: `Action connector '${conn.connectorSlug}' is not registered`,
      };
    }

    return await connector.executeAction({
      context: params.context,
      connectionId: params.connectionId,
      externalAccountId: conn.externalAccountId,
      toolName: params.toolName,
      parameters: params.parameters,
      approvalId: params.approvalId,
    });
  }
}
