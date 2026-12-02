/**
 * 系统成员数据与写入编排：负责成员查询、增改删与关联缓存失效、新增置顶排序及超阈值筛选状态。
 * 存量成员保留服务端顺序以避免改角色时跳行，新加入成员按本次操作顺序置顶展示。
 */
import { useRef, useState } from 'react';
import { App } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { removeSystemMember, saveSystemMembers } from '@/api/systems';
import { invalidateSystemMembersAfterWrite, systemMembersOptions } from '@/queries/systems';
import { useAppSelector } from '@/store/hooks';
import type { PersonCandidate, SystemMember, SystemRole } from '@/types/systems';
import { systemRoleLabels } from '@/utils/systemRoles';

export type RoleFilter = 'all' | SystemRole;

/** 当前成员区的筛选控件与结果提示，人数未超过阈值时不提供。 */
export interface MemberFilters {
  role: RoleFilter;
  keyword: string;
  isActive: boolean;
  emptyDescription: string;
  onRoleChange: (role: RoleFilter) => void;
  onKeywordChange: (keyword: string) => void;
  onClear: () => void;
}

interface SaveVariables {
  people: Pick<PersonCandidate, 'ystId' | 'userName'>[];
  role: SystemRole;
  mode: 'add' | 'update';
}

// 5 人以内一屏可完整浏览，超过后再展示角色与关键字筛选栏并固定列表高度。
const memberFilterThreshold = 5;

function formatAddSuccess(people: Pick<PersonCandidate, 'userName'>[], role: SystemRole) {
  const roleLabel = systemRoleLabels[role];
  const names = people
    .slice(0, 3)
    .map((person) => person.userName)
    .join('、');
  if (people.length === 1) return `已添加 ${names} 为${roleLabel}`;
  if (people.length <= 3) return `已添加 ${names}（共 ${people.length} 人）为${roleLabel}`;
  return `已添加 ${names} 等 ${people.length} 人为${roleLabel}`;
}

export function useSystemMembers(systemName: string) {
  const { message } = App.useApp();
  const client = useQueryClient();
  const currentUserYstId = useAppSelector((state) => state.user.userInfo?.ystId ?? null);

  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [memberQuery, setMemberQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const listRef = useRef<HTMLUListElement>(null);

  const members = useQuery(systemMembersOptions(systemName));
  const allMembers = members.data ?? [];
  const totalCount = allMembers.length;
  const showMemberFilters = totalCount > memberFilterThreshold;
  // 仅在查询成功确认名单缩小后清空条件，刷新失败时保留旧名单上的筛选。
  if (members.isSuccess && !showMemberFilters && (roleFilter !== 'all' || memberQuery !== '')) {
    clearFilters();
  }
  const memberById = new Map(allMembers.map((member) => [member.ystId, member]));

  const save = useMutation({
    mutationFn: (item: SaveVariables) =>
      saveSystemMembers(
        item.people.map((person) => ({
          role: item.role,
          ystId: person.ystId,
          userName: person.userName,
          systemName,
        })),
      ),
    onSuccess: async (_data, item) => {
      const ids = item.people.map((person) => person.ystId);
      const affectsCurrentUser = !!currentUserYstId && ids.includes(currentUserYstId);
      await invalidateSystemMembersAfterWrite(client, systemName, affectsCurrentUser);
      if (item.mode === 'add') {
        setRecentIds((previous) => [...ids, ...previous.filter((id) => !ids.includes(id))]);
        if (roleFilter !== 'all' && roleFilter !== item.role) setRoleFilter('all');
        if (memberQuery.trim()) setMemberQuery('');
        listRef.current?.scrollTo({ top: 0 });
        void message.success(formatAddSuccess(item.people, item.role));
      } else {
        void message.success(
          `已将 ${item.people[0]?.userName ?? '成员'} 设为${systemRoleLabels[item.role]}`,
        );
      }
    },
    onError: (error) => void message.error(error.message),
  });

  const remove = useMutation({
    mutationFn: (member: SystemMember) => removeSystemMember(systemName, member.ystId),
    onSuccess: async (_data, member) => {
      const affectsCurrentUser = !!currentUserYstId && member.ystId === currentUserYstId;
      await invalidateSystemMembersAfterWrite(client, systemName, affectsCurrentUser);
      setRecentIds((previous) => previous.filter((id) => id !== member.ystId));
      void message.success(`已移除 ${member.userName}`);
    },
    onError: (error) => void message.error(error.message),
  });

  const busy = save.isPending || remove.isPending;
  const addingBatch = save.isPending && save.variables?.mode === 'add';
  const updatingYstId =
    save.isPending && save.variables?.mode === 'update'
      ? (save.variables.people[0]?.ystId ?? null)
      : null;
  const removingYstId = remove.isPending ? (remove.variables?.ystId ?? null) : null;

  const roleCounts: Record<SystemRole, number> = { R: 0, D: 0, V: 0 };
  for (const member of allMembers) {
    if (Object.hasOwn(roleCounts, member.role)) roleCounts[member.role] += 1;
  }

  const recentRank = new Map(recentIds.map((id, index) => [id, index]));
  const recentSet = new Set(recentIds);
  const orderedMembers = (() => {
    if (!recentRank.size) return allMembers;
    const recent: SystemMember[] = [];
    const rest: SystemMember[] = [];
    for (const member of allMembers) {
      if (recentRank.has(member.ystId)) recent.push(member);
      else rest.push(member);
    }
    recent.sort((a, b) => (recentRank.get(a.ystId) ?? 0) - (recentRank.get(b.ystId) ?? 0));
    return [...recent, ...rest];
  })();

  const normalizedMemberQuery = memberQuery.trim().toLocaleLowerCase();
  const filters: MemberFilters | null = showMemberFilters
    ? {
        role: roleFilter,
        keyword: memberQuery,
        isActive: roleFilter !== 'all' || Boolean(normalizedMemberQuery),
        emptyDescription:
          normalizedMemberQuery || roleFilter === 'all'
            ? '未找到匹配的当前成员'
            : `暂无${systemRoleLabels[roleFilter]}成员`,
        onRoleChange: setRoleFilter,
        onKeywordChange: setMemberQuery,
        onClear: clearFilters,
      }
    : null;
  const filteredMembers = filters?.isActive
    ? orderedMembers.filter((member) => {
        if (roleFilter !== 'all' && member.role !== roleFilter) return false;
        if (!normalizedMemberQuery) return true;
        return (
          member.userName.toLocaleLowerCase().includes(normalizedMemberQuery) ||
          member.ystId.toLocaleLowerCase().includes(normalizedMemberQuery)
        );
      })
    : orderedMembers;

  async function addMembers(
    people: Pick<PersonCandidate, 'ystId' | 'userName'>[],
    role: SystemRole,
  ) {
    if (!people.length || busy) return false;
    try {
      await save.mutateAsync({ people, role, mode: 'add' });
      return true;
    } catch {
      return false;
    }
  }

  function updateMemberRole(member: SystemMember, role: SystemRole) {
    if (!busy && role !== member.role) {
      save.mutate({ people: [member], role, mode: 'update' });
    }
  }

  function removeMember(member: SystemMember) {
    return remove.mutateAsync(member).catch(() => undefined);
  }

  function clearFilters() {
    setRoleFilter('all');
    setMemberQuery('');
  }

  return {
    currentUserYstId,
    listRef,
    isPending: members.isPending,
    error: members.error,
    refetch: members.refetch,
    totalCount,
    memberById,
    filteredMembers,
    roleCounts,
    recentSet,
    filters,
    busy,
    addingBatch,
    isMemberActionPending: (ystId: string) => ystId === updatingYstId || ystId === removingYstId,
    addMembers,
    updateMemberRole,
    removeMember,
  };
}
