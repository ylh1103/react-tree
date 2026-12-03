/**
 * 系统加入审批的权限、前置核验与展示状态机：
 * 1. 审批人权限：仅平台管理员（userType === '0'）或目标系统的系统管理员（role === 'R'）可审批；
 *    不从负责人字段或姓名推导，在途与异常默认关闭审批。
 * 2. 目录与业务核验：对所有已登录用户均核验目标系统目录（以服务端中文名为准，404 直接阻断）；
 *    确认有权审批后再核验申请人实名、链接姓名差异、是否已加入以及角色变更/唯一管理员降级风险。
 */
import type {
  AllSystemInfo,
  MySystemInfo,
  PersonCandidate,
  SystemMember,
  SystemRole,
} from '@/types/systems.ts';
import type { LoginUser } from '@/types/user.ts';
import type { SystemJoinLinkFields } from '@/utils/systemJoinLink.ts';
import { systemJoinRoleLabels } from '@/utils/systemRoles.ts';

const SYSTEM_NOT_FOUND_MESSAGE = '目标系统不存在或已下线，无法通过申请。';
const SYSTEM_NOT_FOUND_REASON = '目标系统不存在或已下线';

export type ApprovalNotice =
  | { tone: 'checking'; text: string }
  | { tone: 'error'; text: string; canRetry: boolean }
  | { tone: 'warning' | 'info' | 'success'; icon: string; text: string };

export interface ApprovedRecord {
  key: string;
  applicantName: string;
  role: SystemRole;
  previousRole: SystemRole | null;
}

type JoinApprovalUser = Pick<LoginUser, 'ystId' | 'userType'>;

interface JoinApprovalQueryState<T> {
  status: 'pending' | 'error' | 'success';
  fetchStatus: 'fetching' | 'paused' | 'idle';
  data?: T;
  error?: unknown;
  errorMessage?: string;
}

type JoinApprovalAccess =
  | { kind: 'invalid' }
  | { kind: 'checking' }
  | { kind: 'allowed'; via: 'platform-admin' | 'system-admin' }
  | { kind: 'denied'; reason: 'unauthenticated' | 'not-admin'; currentRole: SystemRole | null }
  | { kind: 'error'; message: string };

type JoinApprovalReview =
  | { kind: 'checking' }
  | { kind: 'system-not-found'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'applicant-not-found'; message: string }
  | {
      kind: 'already-member';
      verifiedYstId: string;
      verifiedApplicantName: string;
      nameMismatch: boolean;
      currentRole: SystemRole;
    }
  | {
      kind: 'ready';
      verifiedYstId: string;
      verifiedApplicantName: string;
      nameMismatch: boolean;
      existingRole: SystemRole | null;
      isDemotingLastOwner: boolean;
    };

function normalizeId(value: string) {
  return value.trim().toLocaleLowerCase();
}

export function isSameYstId(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  if (!left || !right) return false;
  return normalizeId(left) === normalizeId(right);
}

export function isSelfAdminDemotion(
  existingRole: SystemRole | null,
  targetRole: SystemRole,
  isSelfRequest: boolean,
): boolean {
  return isSelfRequest && existingRole === 'R' && targetRole !== 'R';
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string' &&
    error.message.trim()
  ) {
    return error.message;
  }
  return fallback;
}

function getQueryErrorMessage<T>(query: JoinApprovalQueryState<T>, fallback: string) {
  return query.errorMessage || getErrorMessage(query.error, fallback);
}

function isQueryBusy<T>(query: JoinApprovalQueryState<T>) {
  return query.fetchStatus === 'fetching' || query.status === 'pending';
}

function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { status?: number; response?: { status?: number }; cause?: unknown };
  return (
    candidate.status === 404 ||
    candidate.response?.status === 404 ||
    (candidate.cause !== undefined && isNotFoundError(candidate.cause))
  );
}

function isSystemNotFound(systemLookup: JoinApprovalQueryState<AllSystemInfo>) {
  return systemLookup.status === 'error' && isNotFoundError(systemLookup.error);
}

/**
 * 计算当前登录用户对目标系统加入申请的审批权限状态。
 * 普通用户处于首次加载或刷新校验中时返回 checking，避免依据旧缓存放行或闪现无权限提示。
 */
export function resolveJoinApprovalAccess(
  systemName: string | null | undefined,
  user: JoinApprovalUser | null | undefined,
  mySystems: JoinApprovalQueryState<MySystemInfo[]>,
): JoinApprovalAccess {
  const targetName = systemName?.trim();
  if (!targetName) return { kind: 'invalid' };
  if (!user) return { kind: 'denied', reason: 'unauthenticated', currentRole: null };
  if (user.userType === '0') return { kind: 'allowed', via: 'platform-admin' };
  if (user.userType !== '1' || !user.ystId?.trim()) {
    return { kind: 'denied', reason: 'not-admin', currentRole: null };
  }
  if (isQueryBusy(mySystems)) {
    return { kind: 'checking' };
  }
  if (mySystems.status === 'error') {
    return {
      kind: 'error',
      message: getQueryErrorMessage(mySystems, '审批权限校验失败，请重试。'),
    };
  }
  const matched = mySystems.data?.find((item) => item.systemName === targetName);
  if (matched?.role === 'R') {
    return { kind: 'allowed', via: 'system-admin' };
  }
  return {
    kind: 'denied',
    reason: 'not-admin',
    currentRole: matched?.role ?? null,
  };
}

/**
 * 在确认当前用户具备审批权限后，综合核验目标系统存在性、申请人实名及当前成员状态。
 * 无论平台管理员还是系统管理员，均等待目录核验完成，防止系统已下线或目录查询异常时误放行。
 */
export function resolveJoinApprovalReview({
  request,
  systemLookup,
  membersQuery,
  personQuery,
}: {
  request: SystemJoinLinkFields;
  systemLookup: JoinApprovalQueryState<AllSystemInfo>;
  membersQuery: JoinApprovalQueryState<SystemMember[]>;
  personQuery: JoinApprovalQueryState<PersonCandidate[]>;
}): JoinApprovalReview {
  // 目标系统明确 404 时立即阻断，无需等待其余核验请求返回。
  if (
    isSystemNotFound(systemLookup) ||
    (membersQuery.status === 'error' && isNotFoundError(membersQuery.error))
  ) {
    return { kind: 'system-not-found', message: SYSTEM_NOT_FOUND_MESSAGE };
  }

  if (isQueryBusy(systemLookup) || isQueryBusy(membersQuery) || isQueryBusy(personQuery)) {
    return { kind: 'checking' };
  }

  if (systemLookup.status === 'error') {
    return {
      kind: 'error',
      message: getQueryErrorMessage(systemLookup, '目标系统校验失败，请重试。'),
    };
  }

  if (membersQuery.status === 'error') {
    return {
      kind: 'error',
      message: getQueryErrorMessage(membersQuery, '系统成员校验失败，请重试。'),
    };
  }

  if (personQuery.status === 'error') {
    return {
      kind: 'error',
      message: getQueryErrorMessage(personQuery, '申请人信息校验失败，请重试。'),
    };
  }

  const normalizedYstId = normalizeId(request.ystId);
  const members = membersQuery.data ?? [];
  const existingMember = members.find((member) => normalizeId(member.ystId) === normalizedYstId);
  const matchedPerson = (personQuery.data ?? []).find(
    (person) => normalizeId(person.ystId) === normalizedYstId,
  );

  if (!matchedPerson && !existingMember) {
    return {
      kind: 'applicant-not-found',
      message: `未找到一事通号为 ${request.ystId} 的人员信息，请核实后再审批。`,
    };
  }

  const verifiedApplicantName =
    matchedPerson?.userName?.trim() || existingMember?.userName?.trim() || '';
  if (!verifiedApplicantName) {
    return {
      kind: 'applicant-not-found',
      message: `未能核实 ${request.ystId} 的有效姓名信息，无法通过申请。`,
    };
  }

  const verifiedYstId =
    matchedPerson?.ystId.trim() || existingMember?.ystId.trim() || request.ystId;
  const nameMismatch = Boolean(request.userName && request.userName !== verifiedApplicantName);

  if (existingMember && existingMember.role === request.role) {
    return {
      kind: 'already-member',
      verifiedYstId,
      verifiedApplicantName,
      nameMismatch,
      currentRole: existingMember.role,
    };
  }

  const ownerCount = members.filter((member) => member.role === 'R').length;
  const isDemotingLastOwner = Boolean(
    existingMember && existingMember.role === 'R' && request.role !== 'R' && ownerCount <= 1,
  );

  return {
    kind: 'ready',
    verifiedYstId,
    verifiedApplicantName,
    nameMismatch,
    existingRole: existingMember?.role ?? null,
    isDemotingLastOwner,
  };
}

function getDeniedNotice(
  access: Extract<JoinApprovalAccess, { kind: 'denied' }>,
  isSelfRequest: boolean,
) {
  if (access.reason === 'unauthenticated') {
    return '当前未登录，请重新登录后再试。';
  }
  if (isSelfRequest) {
    return '这是你发起的申请链接，请转发给该系统管理员或平台管理员审批。';
  }
  if (access.currentRole) {
    return `你当前为该系统${systemJoinRoleLabels[access.currentRole]}，仅该系统管理员或平台管理员可审批。`;
  }
  return '仅该系统管理员或平台管理员可审批此申请。';
}

/** 汇总可执行审批前的提示信息，确保实名差异与角色降级风险同时呈现而不互相覆盖。 */
export function buildReadyApprovalNotice({
  review,
  targetRole,
  accessVia,
  isSelfRequest,
}: {
  review: Extract<JoinApprovalReview, { kind: 'ready' }>;
  targetRole: SystemRole;
  accessVia: 'platform-admin' | 'system-admin';
  isSelfRequest: boolean;
}): ApprovalNotice | null {
  const isSelfDemotion = isSelfAdminDemotion(review.existingRole, targetRole, isSelfRequest);
  const parts: string[] = [];

  if (review.nameMismatch) {
    parts.push(`链接中的姓名与实名不一致，已按实名「${review.verifiedApplicantName}」展示`);
  }
  if (review.isDemotingLastOwner) {
    parts.push(
      `${review.verifiedApplicantName} 是当前唯一的系统管理员，通过后将降级为${systemJoinRoleLabels[targetRole]}，系统将无系统管理员`,
    );
  } else if (isSelfDemotion) {
    parts.push(
      `你当前为该系统管理员，通过后将降级为${systemJoinRoleLabels[targetRole]}并失去系统管理权限`,
    );
  } else if (review.existingRole) {
    parts.push(
      `${review.verifiedApplicantName} 当前为该系统${systemJoinRoleLabels[review.existingRole]}，通过后角色将变更为${systemJoinRoleLabels[targetRole]}`,
    );
  }

  if (parts.length > 0) {
    const isWarning = review.isDemotingLastOwner || isSelfDemotion || review.nameMismatch;
    return {
      tone: isWarning ? 'warning' : 'info',
      icon: isWarning ? 'i-lucide-triangle-alert' : 'i-lucide-arrow-left-right',
      text: `${parts.join('；')}。`,
    };
  }

  if (isSelfRequest) {
    return {
      tone: 'info',
      icon: 'i-lucide-info',
      text: `这是你发起的申请链接，当前以${accessVia === 'platform-admin' ? '平台管理员' : '系统管理员'}身份可审批。`,
    };
  }
  return null;
}

export function getDemotionConfirmCopy(
  review: Extract<JoinApprovalReview, { kind: 'ready' }>,
  targetRole: SystemRole,
  isSelfDemotion: boolean,
) {
  const targetLabel = systemJoinRoleLabels[targetRole];
  if (review.isDemotingLastOwner && isSelfDemotion) {
    return {
      title: '确定将自己降级？',
      content: `你是当前唯一的系统管理员，通过后角色将降级为${targetLabel}，系统将无系统管理员且你将失去管理权限。`,
    };
  }
  if (review.isDemotingLastOwner) {
    return {
      title: `确定变更 ${review.verifiedApplicantName} 的角色？`,
      content: `该成员是当前唯一的系统管理员，通过后将降级为${targetLabel}，系统将无系统管理员。`,
    };
  }
  return {
    title: '确定将自己降级？',
    content: `你当前是该系统的系统管理员，通过后角色将降级为${targetLabel}，你将失去该系统的管理权限。`,
  };
}

/**
 * 统一汇总审批页的状态标识、禁用原因与顶部反馈提示。
 * 对非管理员用户同样等待目标系统目录核验结束，避免先闪现无权限提示再跳变为系统不存在。
 */
export function resolveApprovalPresentation({
  request,
  approvedRecord,
  access,
  systemLookup,
  review,
  isSelfRequest,
}: {
  request: SystemJoinLinkFields | null;
  approvedRecord: ApprovedRecord | null;
  access: JoinApprovalAccess;
  systemLookup: JoinApprovalQueryState<AllSystemInfo>;
  review: JoinApprovalReview | null;
  isSelfRequest: boolean;
}): {
  isVerifying: boolean;
  canApprove: boolean;
  approveDisabledReason: string | undefined;
  notice: ApprovalNotice | null;
} {
  if (!request) {
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: '申请链接不完整或无效',
      notice: null,
    };
  }

  if (approvedRecord) {
    const roleLabel = systemJoinRoleLabels[approvedRecord.role];
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: undefined,
      notice: {
        tone: 'success',
        icon: 'i-lucide-circle-check',
        text: approvedRecord.previousRole
          ? `审批已通过，已将 ${approvedRecord.applicantName} 的角色从${systemJoinRoleLabels[approvedRecord.previousRole]}变更为${roleLabel}。`
          : `审批已通过，已将 ${approvedRecord.applicantName} 添加为该系统${roleLabel}。`,
      },
    };
  }

  if (isSystemNotFound(systemLookup)) {
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: SYSTEM_NOT_FOUND_REASON,
      notice: {
        tone: 'error',
        text: SYSTEM_NOT_FOUND_MESSAGE,
        canRetry: false,
      },
    };
  }

  if (access.kind === 'checking') {
    return {
      isVerifying: true,
      canApprove: false,
      approveDisabledReason: undefined,
      notice: { tone: 'checking', text: '正在校验审批权限…' },
    };
  }

  if (access.kind === 'error') {
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: '权限校验失败，请先重试',
      notice: { tone: 'error', text: access.message, canRetry: true },
    };
  }

  if (access.kind === 'denied') {
    if (access.reason === 'not-admin') {
      if (isQueryBusy(systemLookup)) {
        return {
          isVerifying: true,
          canApprove: false,
          approveDisabledReason: undefined,
          notice: { tone: 'checking', text: '正在核验目标系统信息…' },
        };
      }
      if (systemLookup.status === 'error') {
        return {
          isVerifying: false,
          canApprove: false,
          approveDisabledReason: '信息核验失败，请先重试',
          notice: {
            tone: 'error',
            text: getQueryErrorMessage(systemLookup, '目标系统校验失败，请重试。'),
            canRetry: true,
          },
        };
      }
    }
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: '仅该系统管理员或平台管理员可审批',
      notice: {
        tone: 'warning',
        icon: 'i-lucide-lock',
        text: getDeniedNotice(access, isSelfRequest),
      },
    };
  }

  if (access.kind !== 'allowed') {
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: '申请链接不完整或无效',
      notice: null,
    };
  }

  if (!review || review.kind === 'checking') {
    return {
      isVerifying: true,
      canApprove: false,
      approveDisabledReason: undefined,
      notice: { tone: 'checking', text: '正在核验系统与申请人信息…' },
    };
  }

  if (review.kind === 'error') {
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: '信息核验失败，请先重试',
      notice: { tone: 'error', text: review.message, canRetry: true },
    };
  }

  if (review.kind === 'system-not-found') {
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: SYSTEM_NOT_FOUND_REASON,
      notice: { tone: 'error', text: review.message, canRetry: false },
    };
  }

  if (review.kind === 'applicant-not-found') {
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: '未找到有效的申请人信息',
      notice: { tone: 'warning', icon: 'i-lucide-user-x', text: review.message },
    };
  }

  if (review.kind === 'already-member') {
    const roleText = `${review.verifiedApplicantName} 已是该系统的${systemJoinRoleLabels[review.currentRole]}，无需重复审批。`;
    return {
      isVerifying: false,
      canApprove: false,
      approveDisabledReason: '申请人已是该角色，无需重复审批',
      notice: review.nameMismatch
        ? {
            tone: 'warning',
            icon: 'i-lucide-triangle-alert',
            text: `链接中的姓名与实名不一致，已按实名「${review.verifiedApplicantName}」展示；${roleText}`,
          }
        : {
            tone: 'info',
            icon: 'i-lucide-circle-check',
            text: roleText,
          },
    };
  }

  return {
    isVerifying: false,
    canApprove: true,
    approveDisabledReason: undefined,
    notice: buildReadyApprovalNotice({
      review,
      targetRole: request.role,
      accessVia: access.via,
      isSelfRequest,
    }),
  };
}
