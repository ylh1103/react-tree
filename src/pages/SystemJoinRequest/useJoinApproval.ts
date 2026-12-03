/**
 * 系统加入审批页的数据编排 Hook：负责审批人权限核验、目标系统/成员/人员并发核验、
 * 风险确认、真实成员写入及缓存失效，将业务状态与页面展示解耦。
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { App } from 'antd';
import { saveSystemMembers } from '@/api/systems';
import {
  invalidateSystemMembersAfterWrite,
  mySystemsOptions,
  personSearchOptions,
  systemByNameOptions,
  systemMembersOptions,
} from '@/queries/systems';
import { useAppSelector } from '@/store/hooks';
import type { SystemRole } from '@/types/systems';
import { readSystemJoinLink, type SystemJoinLinkFields } from '@/utils/systemJoinLink';
import { systemJoinRoleLabels } from '@/utils/systemRoles';
import {
  getDemotionConfirmCopy,
  isSameYstId,
  isSelfAdminDemotion,
  resolveApprovalPresentation,
  resolveJoinApprovalAccess,
  resolveJoinApprovalReview,
  type ApprovedRecord,
} from './approvalAccess';

interface ApprovePayload {
  key: string;
  systemName: string;
  ystId: string;
  userName: string;
  role: SystemRole;
  previousRole: SystemRole | null;
}

function toQueryState<T>(query: UseQueryResult<T>) {
  return {
    status: query.status,
    fetchStatus: query.fetchStatus,
    data: query.data,
    error: query.error,
    errorMessage: query.error?.message,
  };
}

export function useJoinApproval(params: URLSearchParams) {
  const queryClient = useQueryClient();
  const { message, modal } = App.useApp();
  const [approvedRecord, setApprovedRecord] = useState<ApprovedRecord | null>(null);

  const currentYstId = useAppSelector((state) => state.user.userInfo?.ystId ?? null);
  const currentUserType = useAppSelector((state) => state.user.userInfo?.userType ?? null);
  const currentUser =
    currentYstId !== null && currentUserType !== null
      ? { ystId: currentYstId, userType: currentUserType }
      : null;

  const request: SystemJoinLinkFields | null = readSystemJoinLink(params);
  const requestKey = request ? `${request.systemName}\0${request.ystId}\0${request.role}` : null;
  const activeApprovedRecord =
    requestKey && approvedRecord?.key === requestKey ? approvedRecord : null;
  const isApproved = Boolean(activeApprovedRecord);
  const targetSystemName = request?.systemName ?? '';
  const targetYstId = request?.ystId ?? '';

  // 路由 loader 已在导航进入时按 staleTime: 0 触发预热；挂载时直接复用在途或刚完成的结果，避免重复请求。
  const mySystemsQuery = useQuery({
    ...mySystemsOptions(currentYstId),
    enabled: Boolean(request) && Boolean(currentYstId?.trim()) && currentUserType === '1',
    refetchOnMount: false,
    retryOnMount: false,
  });

  const access = resolveJoinApprovalAccess(
    request?.systemName,
    currentUser,
    toQueryState(mySystemsQuery),
  );

  // 所有已登录用户均订阅目标系统目录，统一展示服务端真实中文名并识别系统不存在（404）。
  const systemLookupQuery = useQuery({
    ...systemByNameOptions(targetSystemName, currentYstId),
    enabled: Boolean(request) && Boolean(currentUser),
    refetchOnMount: false,
    retryOnMount: false,
  });

  const canInspectTarget = Boolean(request) && access.kind === 'allowed';

  // 仅在确认当前用户具备审批权限后才订阅成员和人员信息，避免无权限用户探测数据。
  // 当普通用户经重试后 canInspectTarget 由 false 变为 true 时，TanStack Query 仍会按 staleTime: 0 重拉最新成员。
  const membersQuery = useQuery({
    ...systemMembersOptions(targetSystemName),
    enabled: canInspectTarget,
    refetchOnMount: false,
    retryOnMount: false,
  });
  const personQuery = useQuery({
    ...personSearchOptions(targetYstId),
    enabled: canInspectTarget,
    retryOnMount: false,
  });

  const systemLookupState = toQueryState(systemLookupQuery);
  const review =
    request && access.kind === 'allowed'
      ? resolveJoinApprovalReview({
          request,
          systemLookup: systemLookupState,
          membersQuery: toQueryState(membersQuery),
          personQuery: toQueryState(personQuery),
        })
      : null;

  const approveMutation = useMutation({
    mutationFn: (payload: ApprovePayload) =>
      saveSystemMembers([
        {
          systemName: payload.systemName,
          ystId: payload.ystId,
          userName: payload.userName,
          role: payload.role,
        },
      ]),
    onSuccess: (_data, payload) => {
      setApprovedRecord({
        key: payload.key,
        applicantName: payload.userName,
        role: payload.role,
        previousRole: payload.previousRole,
      });
      const affectsCurrentUser = isSameYstId(payload.ystId, currentYstId);
      void invalidateSystemMembersAfterWrite(queryClient, payload.systemName, affectsCurrentUser);
      const roleLabel = systemJoinRoleLabels[payload.role];
      void message.success(
        payload.previousRole
          ? `已将 ${payload.userName} 的角色变更为${roleLabel}`
          : `已通过 ${payload.userName} 的加入申请`,
      );
    },
    onError: (error, payload) => {
      void message.error(error.message || '审批失败，请稍后重试');
      void queryClient.invalidateQueries({ queryKey: mySystemsOptions(currentYstId).queryKey });
      void queryClient.invalidateQueries({
        queryKey: systemByNameOptions(payload.systemName, currentYstId).queryKey,
      });
      void queryClient.invalidateQueries({
        queryKey: systemMembersOptions(payload.systemName).queryKey,
      });
    },
  });

  const displayYstId =
    review && (review.kind === 'ready' || review.kind === 'already-member')
      ? review.verifiedYstId
      : (request?.ystId ?? '');
  const displayApplicantName =
    review && (review.kind === 'ready' || review.kind === 'already-member')
      ? review.verifiedApplicantName
      : (request?.userName ?? '');
  const displaySystemChineseName = systemLookupQuery.isSuccess
    ? (systemLookupQuery.data.systemChineseName?.trim() ?? '')
    : '';
  const isSystemChineseNameLoading =
    Boolean(request) &&
    Boolean(currentUser) &&
    !systemLookupQuery.isSuccess &&
    (systemLookupQuery.isFetching || systemLookupQuery.isPending);

  const isSelfRequest = Boolean(request && isSameYstId(currentYstId, displayYstId));
  const { isVerifying, canApprove, approveDisabledReason, notice } = resolveApprovalPresentation({
    request,
    approvedRecord: activeApprovedRecord,
    access,
    systemLookup: systemLookupState,
    review,
    isSelfRequest,
  });
  const isRoleChange = Boolean(review?.kind === 'ready' && review.existingRole);

  function submitApproval(payload: ApprovePayload) {
    if (approveMutation.isPending) return;
    approveMutation.mutate(payload);
  }

  function handleApprove() {
    if (!request || !requestKey || !canApprove || review?.kind !== 'ready') return;
    // 捕获点击时刻已核验的写入快照，避免二次确认期间因外部状态变化导致回调失效。
    const payload: ApprovePayload = {
      key: requestKey,
      systemName: request.systemName,
      ystId: review.verifiedYstId,
      userName: review.verifiedApplicantName,
      role: request.role,
      previousRole: review.existingRole,
    };
    const isSelfDemotion = isSelfAdminDemotion(review.existingRole, request.role, isSelfRequest);
    if (review.isDemotingLastOwner || isSelfDemotion) {
      const { title, content } = getDemotionConfirmCopy(review, request.role, isSelfDemotion);
      modal.confirm({
        title,
        content,
        centered: true,
        okText: '确认变更',
        cancelText: '取消',
        okButtonProps: { danger: true },
        focusable: { autoFocusButton: 'cancel' },
        onOk: () => submitApproval(payload),
      });
      return;
    }
    submitApproval(payload);
  }

  /** 一次性并行重试所有失败的核验请求，避免网络抖动后反复点击多次重试。 */
  function handleRetry() {
    if (mySystemsQuery.isError) void mySystemsQuery.refetch();
    if (systemLookupQuery.isError) void systemLookupQuery.refetch();
    if (membersQuery.isError) void membersQuery.refetch();
    if (personQuery.isError) void personQuery.refetch();
  }

  return {
    request,
    displayYstId,
    displayApplicantName,
    displaySystemChineseName,
    isSystemChineseNameLoading,
    isApproved,
    isVerifying,
    isSubmitting: approveMutation.isPending,
    isRoleChange,
    canApprove,
    approveDisabledReason,
    notice,
    handleApprove,
    handleRetry,
  };
}
