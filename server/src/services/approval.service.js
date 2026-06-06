import crypto from 'node:crypto';

const pendingApprovals = new Map();

export const approvalService = {
  create({ chatId, contactName, body, reply, mediaType }) {
    const approval = {
      id: crypto.randomUUID(),
      chatId,
      contactName,
      body,
      reply,
      mediaType,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    pendingApprovals.set(approval.id, approval);
    return approval;
  },

  list() {
    return Array.from(pendingApprovals.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  get(id) {
    return pendingApprovals.get(id) || null;
  },

  resolve(id, status) {
    const approval = pendingApprovals.get(id);
    if (!approval) return null;
    approval.status = status;
    approval.resolvedAt = new Date().toISOString();
    pendingApprovals.delete(id);
    return approval;
  }
};
