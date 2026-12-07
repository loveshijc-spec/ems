// 审批状态机（展示与预检逻辑；最终裁决在数据库 fn_act_approval）
export const REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'withdrawn', 'cancelled'] as const;
export const TASK_STATUSES = ['pending', 'approved', 'rejected', 'transferred', 'added'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];

export function canActOnRequest(reqStatus: string, taskStatus: string): boolean {
  return reqStatus === 'pending' && taskStatus === 'pending';
}

export function isNodeDone(sign: 'any' | 'all', tasks: { status: string }[]): boolean {
  if (tasks.some((t) => t.status === 'approved')) return sign === 'any' ? true : isAllApproved(tasks);
  return isAllApproved(tasks);
}

export function isAllApproved(tasks: { status: string }[]): boolean {
  return tasks.length > 0 && tasks.every((t) => t.status === 'approved');
}

export function progressOf(
  nodes: { idx: number; name: string; status: string }[],
  currentNode: number,
): { done: number; total: number; currentName: string | null } {
  const done = nodes.filter((n) => n.status === 'approved').length;
  const cur = nodes.find((n) => n.idx === currentNode);
  return { done, total: nodes.length, currentName: cur?.name ?? null };
}

export const ACTION_LABELS: Record<string, string> = {
  submit: '提交',
  agree: '同意',
  reject: '驳回',
  transfer: '转办',
  addsign: '加签',
  comment: '评论',
  withdraw: '撤回',
  finish: '通过生效',
  cc: '抄送',
};

export const STATUS_LABELS: Record<string, string> = {
  pending: '审批中',
  approved: '已通过',
  rejected: '已驳回',
  withdrawn: '已撤回',
  cancelled: '已取消',
  draft: '草稿',
};
