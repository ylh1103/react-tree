/**
 * 系统人员管理弹窗：支持检索一事通人员并暂存多选批量加入，按角色统计与关键字筛选当前成员，就地修改角色或移除。
 * 搜索框与待添加托盘分离，避免多选标签撑高输入框；新加入成员置顶展示，存量成员保持原顺序以避免改角色时跳行。
 */
import { useRef, useState } from 'react';
import {
  Alert,
  App,
  Avatar,
  Button,
  ConfigProvider,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Skeleton,
  Space,
  Tag,
  Tooltip,
  theme,
} from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebounce } from 'ahooks';
import { removeSystemMember, saveSystemMembers } from '@/api/systems';
import { personSearchOptions, systemMembersOptions } from '@/queries/systems';
import { useAppSelector } from '@/store/hooks';
import type { PersonCandidate, SystemInfo, SystemMember, SystemRole } from '@/types/systems';
import { systemRoleLabels } from '@/utils/systemRoles';
import { systemRoleOrder, systemRoleTags } from '../systemAppearance';

type RoleFilter = 'all' | SystemRole;

interface CandidateOption {
  value: string;
  label: string;
  person: PersonCandidate;
  existingRole?: SystemRole;
  disabled: boolean;
}

interface RoleOption {
  value: SystemRole;
  label: string;
}

interface SaveVariables {
  people: Pick<PersonCandidate, 'ystId' | 'userName'>[];
  role: SystemRole;
  mode: 'add' | 'update';
}

const roleOptions: RoleOption[] = systemRoleOrder.map((role) => ({
  value: role,
  label: systemRoleLabels[role],
}));

const personAvatarTones = [
  'bg-[#e6f4ff]! text-[#0958d9]! [html[data-theme=dark]_&]:bg-[#1d3a5f]! [html[data-theme=dark]_&]:text-[#69b1ff]!',
  'bg-[#e6fffb]! text-[#006d75]! [html[data-theme=dark]_&]:bg-[#163c3e]! [html[data-theme=dark]_&]:text-[#5cdbd3]!',
  'bg-[#f0f5ff]! text-[#1d39c4]! [html[data-theme=dark]_&]:bg-[#222c56]! [html[data-theme=dark]_&]:text-[#85a5ff]!',
  'bg-[#f9f0ff]! text-[#531dab]! [html[data-theme=dark]_&]:bg-[#30224c]! [html[data-theme=dark]_&]:text-[#b37feb]!',
  'bg-[#f6ffed]! text-[#237804]! [html[data-theme=dark]_&]:bg-[#1d3b24]! [html[data-theme=dark]_&]:text-[#73d13d]!',
  'bg-[#fff7e6]! text-[#ad4e00]! [html[data-theme=dark]_&]:bg-[#422f1d]! [html[data-theme=dark]_&]:text-[#ffc069]!',
] as const;

/** 按人员标识稳定分配浅深主题适配的头像色，便于在多人列表中快速区分人员。 */
function personAvatarTone(key: string) {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return personAvatarTones[hash % personAvatarTones.length];
}

/** 室组信息过长，仅展示末两级，完整路径放在提示中。 */
function shortOrg(orgName: string) {
  return orgName.split('/').filter(Boolean).slice(-2).join(' / ');
}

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

function removeConfirmCopy(member: SystemMember, isSelf: boolean, isLastOwner: boolean) {
  if (isSelf && isLastOwner) {
    return {
      title: '确定将自己移出此系统？',
      description: '你是当前唯一的系统负责人，移除后系统将无负责人且你将失去访问权限',
    };
  }
  if (isSelf) {
    return {
      title: '确定将自己移出此系统？',
      description: '移除后你将失去此系统的访问与管理权限',
    };
  }
  if (isLastOwner) {
    return {
      title: `确定移除 ${member.userName}？`,
      description: '该成员是当前唯一的系统负责人，移除后系统将无负责人管理',
    };
  }
  return {
    title: `确定移除 ${member.userName}？`,
    description: '移除后该成员将无法访问此系统',
  };
}

export default function SystemMembersModal({
  system,
  onClose,
}: {
  system: SystemInfo;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const client = useQueryClient();
  const currentUserYstId = useAppSelector((state) => state.user.userInfo?.ystId ?? null);
  const systemName = system.systemName;
  const chineseName = system.systemChineseName?.trim();

  const [keyword, setKeyword] = useState('');
  const [popupOpen, setPopupOpen] = useState(false);
  const [pickedList, setPickedList] = useState<PersonCandidate[]>([]);
  const [newRole, setNewRole] = useState<SystemRole>('D');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [memberQuery, setMemberQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const trimmedKeyword = keyword.trim();
  const delayedKeyword = useDebounce(trimmedKeyword, { wait: 300 });
  const searchKey = trimmedKeyword === delayedKeyword ? delayedKeyword : '';

  const members = useQuery(systemMembersOptions(systemName));
  const search = useQuery({ ...personSearchOptions(searchKey), enabled: !!searchKey });

  const allMembers = members.data ?? [];
  const memberById = new Map(allMembers.map((member) => [member.ystId, member]));

  // 已成为系统成员的人员自动从待添加列表中剔除，避免外部刷新后重复提交。
  const selectedCandidates = pickedList.filter((person) => !memberById.has(person.ystId));
  const pickedIdSet = new Set(selectedCandidates.map((person) => person.ystId));

  async function invalidateAfterWrite(affectedYstIds: string[]) {
    const tasks: Promise<unknown>[] = [client.invalidateQueries(systemMembersOptions(systemName))];
    // 当前登录用户的成员关系变化时，同步刷新我的系统目录、全量目录标记与工作区授权缓存。
    if (currentUserYstId && affectedYstIds.includes(currentUserYstId)) {
      tasks.push(
        client.invalidateQueries({ queryKey: ['systems', 'mine'] }),
        client.invalidateQueries({ queryKey: ['systems', 'catalog'] }),
        client.invalidateQueries({ queryKey: ['system-access', systemName] }),
      );
    }
    await Promise.all(tasks);
  }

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
      await invalidateAfterWrite(ids);
      if (item.mode === 'add') {
        setPickedList([]);
        setKeyword('');
        setPopupOpen(false);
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
      await invalidateAfterWrite([member.ystId]);
      setRecentIds((previous) => previous.filter((id) => id !== member.ystId));
      void message.success(`已移除 ${member.userName}`);
    },
    onError: (error) => void message.error(error.message),
  });

  const busy = save.isPending || remove.isPending;
  const addingBatch = save.isPending && save.variables?.mode === 'add';

  const candidates = search.data ?? [];
  const candidateOptions: CandidateOption[] = candidates.map((person) => {
    const existingRole = memberById.get(person.ystId)?.role;
    return {
      value: person.ystId,
      label: `${person.userName} ${person.ystId}`,
      person,
      existingRole,
      disabled: Boolean(existingRole),
    };
  });

  const selectableInSearch = candidates.filter((person) => !memberById.has(person.ystId));
  const unpickedInSearch = selectableInSearch.filter((person) => !pickedIdSet.has(person.ystId));
  const pickedInSearchCount = selectableInSearch.length - unpickedInSearch.length;

  const searching = Boolean(trimmedKeyword) && (!searchKey || search.isFetching);
  // 空输入点击聚焦时不弹出空白提示层遮挡下方成员列表，输入关键字后再展开检索弹层。
  const mergedPopupOpen = popupOpen && Boolean(trimmedKeyword);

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
  const filteredMembers = orderedMembers.filter((member) => {
    if (roleFilter !== 'all' && member.role !== roleFilter) return false;
    if (!normalizedMemberQuery) return true;
    return (
      member.userName.toLocaleLowerCase().includes(normalizedMemberQuery) ||
      member.ystId.toLocaleLowerCase().includes(normalizedMemberQuery)
    );
  });

  const roleIconColors: Record<SystemRole, string> = {
    R: token.gold6,
    D: token.blue6,
    V: token.cyan6,
  };

  const renderRoleItem = (role: SystemRole) => (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`${systemRoleTags[role].icon} size-14px shrink-0`}
        style={{ color: roleIconColors[role] }}
        aria-hidden="true"
      />
      <span>{systemRoleLabels[role]}</span>
    </span>
  );

  const hasActiveFilter = roleFilter !== 'all' || Boolean(normalizedMemberQuery);

  function handleSelectCandidate(ystId: string, option: CandidateOption) {
    const isAlreadyPicked = pickedIdSet.has(ystId);
    if (isAlreadyPicked) {
      setPickedList((previous) => previous.filter((item) => item.ystId !== ystId));
      return;
    }
    setPickedList((previous) => [...previous, option.person]);
    // 当前检索结果中没有其他可继续勾选的人员时，自动清空输入并收起下拉，避免弹层遮挡提交操作。
    const hasRemainingSelectable = selectableInSearch.some(
      (item) => item.ystId !== ystId && !pickedIdSet.has(item.ystId),
    );
    if (!hasRemainingSelectable) {
      setKeyword('');
      setPopupOpen(false);
    }
  }

  return (
    <Modal
      open
      centered
      width="min(760px, calc(100vw - 32px))"
      title={
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 pr-6">
          <span className="text-18px font-600 leading-26px text-text">人员管理 · {systemName}</span>
          {chineseName && (
            <span className="truncate text-13px font-400 leading-20px text-text-secondary">
              {chineseName}
            </span>
          )}
        </div>
      }
      footer={null}
      onCancel={() => {
        if (!busy) onClose();
      }}
      mask={{ closable: !busy }}
      closable={!busy}
      keyboard={!busy}
      classNames={{ body: 'pt-3!' }}
    >
      <section aria-label="添加成员">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h3 className="m-0 text-14px font-600 leading-20px text-text">添加成员</h3>
          <span className="inline-flex items-center gap-1 text-12px leading-18px text-text-muted">
            <span
              className="i-lucide-info size-13px shrink-0 text-accent-text"
              aria-hidden="true"
            />
            一事通接口限制，ODC 用户需要登录一次平台才能搜索到
          </span>
        </div>

        <div className="flex flex-col gap-2 min-[520px]:flex-row min-[520px]:items-center">
          <Space.Compact className="w-full min-w-0 min-[520px]:flex-1">
            <Select<string[], CandidateOption>
              mode="multiple"
              aria-label="搜索待添加成员"
              value={[]}
              open={mergedPopupOpen}
              onOpenChange={(nextOpen) => {
                setPopupOpen(nextOpen);
                if (!nextOpen && selectedCandidates.length > 0) setKeyword('');
              }}
              showSearch={{
                filterOption: false,
                searchValue: keyword,
                onSearch: (next) => {
                  setKeyword(next);
                  setPopupOpen(Boolean(next.trim()));
                },
                autoClearSearchValue: false,
              }}
              prefix={
                <span
                  className={
                    searching
                      ? 'i-lucide-loader-circle size-14px animate-spin text-accent-text motion-reduce:animate-none'
                      : 'i-lucide-search size-14px text-text-muted'
                  }
                  aria-hidden="true"
                />
              }
              suffixIcon={null}
              menuItemSelectedIcon={null}
              className="min-w-0 flex-1"
              placeholder={
                selectedCandidates.length > 0
                  ? '继续搜索以添加更多成员…'
                  : '搜索姓名、一事通号或室组添加成员'
              }
              options={candidateOptions}
              allowClear
              onClear={() => {
                setKeyword('');
                setPopupOpen(false);
              }}
              disabled={addingBatch}
              onSelect={handleSelectCandidate}
              popupRender={(menu) => (
                <div>
                  {menu}
                  {!searching && !search.error && selectableInSearch.length > 1 && (
                    <div
                      onMouseDown={(event) => event.preventDefault()}
                      className="flex items-center justify-between gap-2 border-0 border-t border-solid border-divider px-3 py-1.5 text-12px text-text-muted"
                    >
                      <span className="tabular-nums">
                        可选 {selectableInSearch.length} 人
                        {pickedInSearchCount > 0 ? ` · 已选 ${pickedInSearchCount} 人` : ''}
                      </span>
                      <div className="flex items-center gap-1">
                        {unpickedInSearch.length > 0 && (
                          <Button
                            type="link"
                            size="small"
                            className="h-auto! px-1.5! py-0! text-12px!"
                            onClick={() => {
                              setPickedList((previous) => {
                                const existing = new Set(previous.map((item) => item.ystId));
                                return [
                                  ...previous,
                                  ...unpickedInSearch.filter((item) => !existing.has(item.ystId)),
                                ];
                              });
                              setKeyword('');
                              setPopupOpen(false);
                            }}
                          >
                            全选 ({unpickedInSearch.length})
                          </Button>
                        )}
                        <Button
                          type="text"
                          size="small"
                          className="h-22px! px-2! text-12px! text-text-secondary!"
                          onClick={() => {
                            setPopupOpen(false);
                            setKeyword('');
                          }}
                        >
                          完成
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              notFoundContent={
                searching ? (
                  <div className="flex items-center justify-center gap-2 py-4 text-13px text-text-secondary">
                    <span
                      className="i-lucide-loader-circle size-15px animate-spin text-accent-text motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    正在检索人员…
                  </div>
                ) : search.error ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 py-4 text-13px text-danger">
                    <span className="i-lucide-circle-alert size-15px shrink-0" aria-hidden="true" />
                    <span>{search.error.message}</span>
                    <Button
                      type="link"
                      size="small"
                      className="h-auto! p-0!"
                      onClick={() => void search.refetch()}
                    >
                      重试
                    </Button>
                  </div>
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    className="my-3!"
                    description="未找到匹配人员"
                  />
                )
              }
              optionRender={({ data }) => {
                const isPicked = pickedIdSet.has(data.person.ystId);
                return (
                  <div
                    className="flex min-w-0 items-center gap-2.5 py-0.5"
                    title={data.person.orgName}
                  >
                    <Avatar
                      size={30}
                      className={`${personAvatarTone(data.person.ystId)} shrink-0 text-12px! font-600!`}
                      aria-hidden="true"
                    >
                      {Array.from(data.person.userName)[0]}
                    </Avatar>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-500 text-text">{data.person.userName}</span>
                        <span className="shrink-0 text-12px text-text-muted tabular-nums">
                          {data.person.ystId}
                        </span>
                      </span>
                      <span className="truncate text-12px leading-16px text-text-secondary">
                        {shortOrg(data.person.orgName) || '暂未配置组织'}
                      </span>
                    </div>
                    {data.existingRole ? (
                      <Tag
                        variant="filled"
                        color={systemRoleTags[data.existingRole].color}
                        className="m-0! shrink-0! px-1.5! text-11px! leading-18px!"
                      >
                        已是{systemRoleLabels[data.existingRole]}
                      </Tag>
                    ) : isPicked ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-hover px-2 py-0.5 text-12px leading-18px font-500 text-accent-text">
                        <span className="i-lucide-check size-12px" aria-hidden="true" />
                        已选
                      </span>
                    ) : (
                      <span
                        className="i-lucide-plus size-15px shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              }}
            />
            <Select<SystemRole, RoleOption>
              aria-label="新成员角色"
              className="w-136px shrink-0 min-[480px]:w-144px"
              value={newRole}
              options={roleOptions}
              disabled={addingBatch}
              labelRender={({ value }) =>
                typeof value === 'string' && Object.hasOwn(systemRoleLabels, value)
                  ? renderRoleItem(value as SystemRole)
                  : value
              }
              optionRender={({ data }) => renderRoleItem(data.value)}
              onChange={setNewRole}
            />
          </Space.Compact>

          <Button
            type="primary"
            icon={<span className="i-lucide-user-plus size-14px" aria-hidden="true" />}
            className="w-full shrink-0 tabular-nums min-[520px]:w-auto"
            disabled={selectedCandidates.length === 0 || (busy && !addingBatch)}
            loading={addingBatch}
            onClick={() => {
              if (!selectedCandidates.length || busy) return;
              save.mutate({ people: selectedCandidates, role: newRole, mode: 'add' });
            }}
          >
            {selectedCandidates.length > 1 ? `添加 (${selectedCandidates.length})` : '添加'}
          </Button>
        </div>

        {selectedCandidates.length > 0 && (
          <div
            aria-label="待添加成员"
            className="mt-2.5 flex items-start gap-2 rounded-ui border border-solid border-border-subtle bg-sidebar px-2.5 py-1.5"
          >
            <span className="inline-flex h-28px shrink-0 items-center gap-1 pl-0.5 text-12px font-500 text-text-secondary tabular-nums">
              待添加
              <span className="rounded-full bg-hover px-1.5 text-11px leading-18px font-600 text-accent-text">
                {selectedCandidates.length}
              </span>
            </span>
            <ul className="m-0 flex max-h-92px min-w-0 flex-1 list-none flex-wrap items-center gap-1.5 overflow-y-auto overscroll-contain p-0 [scrollbar-width:thin]">
              {selectedCandidates.map((person) => (
                <li
                  key={person.ystId}
                  title={`${person.userName} (${person.ystId})${person.orgName ? ` · ${person.orgName}` : ''}`}
                  className="box-border inline-flex h-28px max-w-full items-center gap-1.5 rounded-control border border-solid border-border-subtle bg-surface pl-1 pr-1"
                >
                  <Avatar
                    size={20}
                    className={`${personAvatarTone(person.ystId)} shrink-0 text-11px! font-600! leading-20px!`}
                    aria-hidden="true"
                  >
                    {Array.from(person.userName)[0]}
                  </Avatar>
                  <span className="truncate text-13px leading-20px font-500 text-text">
                    {person.userName}
                  </span>
                  <span className="shrink-0 text-12px leading-20px text-text-muted tabular-nums">
                    {person.ystId}
                  </span>
                  <button
                    type="button"
                    disabled={addingBatch}
                    aria-label={`取消选择 ${person.userName}`}
                    onClick={() =>
                      setPickedList((previous) =>
                        previous.filter((item) => item.ystId !== person.ystId),
                      )
                    }
                    className="inline-flex size-20px shrink-0 cursor-pointer items-center justify-center rounded-[max(0px,calc(var(--control-radius)-2px))] border-0 bg-transparent p-0 text-text-muted transition-colors duration-150 motion-reduce:transition-none hover:bg-sidebar hover:text-text disabled:cursor-not-allowed disabled:opacity-50 layout-focus"
                  >
                    <span className="i-lucide-x size-13px" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {selectedCandidates.length > 1 && (
              <Button
                type="text"
                size="small"
                disabled={addingBatch}
                onClick={() => setPickedList([])}
                className="h-28px! shrink-0 px-2! text-12px! text-text-secondary! hover:text-danger!"
              >
                清空
              </Button>
            )}
          </div>
        )}
      </section>

      <hr className="my-4 border-0 border-t border-solid border-divider" />

      {members.error && (
        <Alert
          className="mb-4!"
          type="error"
          showIcon
          title={members.error.message}
          action={
            <Button size="small" onClick={() => void members.refetch()}>
              重试
            </Button>
          }
        />
      )}

      <section aria-label="当前成员">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="m-0 text-14px font-600 leading-20px text-text">当前成员</h3>
            {!members.isPending && allMembers.length === 0 && (
              <span className="rounded-full bg-hover px-2 text-12px leading-20px font-500 text-accent-text tabular-nums">
                0
              </span>
            )}
          </div>
          {!members.isPending && hasActiveFilter && allMembers.length > 0 && (
            <span className="text-12px leading-18px text-text-muted tabular-nums">
              筛选出 {filteredMembers.length} / {allMembers.length} 人
            </span>
          )}
        </div>

        {!members.isPending && allMembers.length > 0 && (
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <ConfigProvider
                theme={{
                  components: {
                    Segmented: {
                      trackBg: 'var(--color-sidebar)',
                      trackPadding: 2,
                      itemColor: 'var(--color-text-secondary)',
                      itemSelectedBg: 'var(--color-settings-surface)',
                      itemSelectedColor: 'var(--color-surface-text)',
                    },
                  },
                }}
              >
                <Segmented<RoleFilter>
                  aria-label="按角色筛选当前成员"
                  value={roleFilter}
                  onChange={setRoleFilter}
                  className="border border-solid border-border-subtle [&_.ant-segmented-item-label]:px-2.5! [&_.ant-segmented-item-label]:text-13px [&_.ant-segmented-item-selected]:font-500 [&_.ant-segmented-item-selected]:shadow-none! [&_.ant-segmented-thumb]:shadow-none!"
                  options={[
                    {
                      value: 'all',
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <span>全部</span>
                          <span className="text-12px text-text-muted tabular-nums">
                            {allMembers.length}
                          </span>
                        </span>
                      ),
                    },
                    ...systemRoleOrder.map((role) => ({
                      value: role,
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`${systemRoleTags[role].icon} size-13px shrink-0`}
                            style={{ color: roleIconColors[role] }}
                            aria-hidden="true"
                          />
                          <span>{systemRoleLabels[role]}</span>
                          <span className="text-12px text-text-muted tabular-nums">
                            {roleCounts[role]}
                          </span>
                        </span>
                      ),
                    })),
                  ]}
                />
              </ConfigProvider>
            </div>
            <Input
              allowClear
              aria-label="搜索当前成员"
              placeholder="搜索姓名或工号"
              value={memberQuery}
              onChange={(event) => setMemberQuery(event.target.value)}
              prefix={
                <span className="i-lucide-search size-14px text-text-muted" aria-hidden="true" />
              }
              className="w-full! min-[640px]:w-208px!"
            />
          </div>
        )}

        {members.isPending ? (
          <div
            aria-busy="true"
            aria-label="正在加载成员列表"
            className="divide-x-0 divide-y divide-solid divide-border-subtle overflow-hidden rounded-ui border border-solid border-border-subtle bg-surface"
          >
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center gap-3 px-3.5 py-2.5">
                <Skeleton.Avatar active size={36} shape="circle" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Skeleton.Input
                    active
                    size="small"
                    className="w-96px! leading-none! [&_.ant-skeleton-input]:h-14px! [&_.ant-skeleton-input]:min-w-0!"
                  />
                  <Skeleton.Input
                    active
                    size="small"
                    className="w-72px! leading-none! [&_.ant-skeleton-input]:h-12px! [&_.ant-skeleton-input]:min-w-0!"
                  />
                </div>
                <Skeleton.Input
                  active
                  size="small"
                  className="w-144px! leading-none! [&_.ant-skeleton-input]:h-32px! [&_.ant-skeleton-input]:min-w-0! [&_.ant-skeleton-input]:rounded-control!"
                />
              </div>
            ))}
          </div>
        ) : allMembers.length === 0 ? (
          <div className="rounded-ui border border-solid border-border-subtle bg-surface py-8">
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              className="m-0!"
              description="暂无系统成员，可在上方搜索并添加"
            />
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-ui border border-solid border-border-subtle bg-surface py-8">
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              className="m-0!"
              description={
                normalizedMemberQuery
                  ? '未找到匹配的当前成员'
                  : `暂无${systemRoleLabels[roleFilter as SystemRole]}成员`
              }
            />
            <Button
              size="small"
              onClick={() => {
                setRoleFilter('all');
                setMemberQuery('');
              }}
            >
              清除筛选
            </Button>
          </div>
        ) : (
          <ul
            ref={listRef}
            className="m-0 max-h-[min(324px,44vh)] list-none divide-x-0 divide-y divide-solid divide-border-subtle overflow-y-auto overscroll-contain rounded-ui border border-solid border-border-subtle bg-surface p-0 [scrollbar-width:thin]"
          >
            {filteredMembers.map((member) => {
              const isSelf = Boolean(currentUserYstId && member.ystId === currentUserYstId);
              const isRecent = recentSet.has(member.ystId);
              const isLastOwner = member.role === 'R' && roleCounts.R <= 1;
              const isConfirming = confirmingId === member.ystId;
              const updatingRole =
                save.isPending &&
                save.variables?.mode === 'update' &&
                save.variables.people[0]?.ystId === member.ystId;
              const removingMember = remove.isPending && remove.variables?.ystId === member.ystId;
              const confirmCopy = removeConfirmCopy(member, isSelf, isLastOwner);

              return (
                <li
                  key={member.ystId}
                  className={`group flex items-center gap-3 px-3.5 py-2.5 transition-colors duration-150 motion-reduce:transition-none hover:bg-hover ${
                    isConfirming ? 'bg-hover' : ''
                  }`}
                >
                  <Avatar
                    size={36}
                    className={`${personAvatarTone(member.ystId)} shrink-0 text-14px! font-600!`}
                    aria-hidden="true"
                  >
                    {Array.from(member.userName)[0]}
                  </Avatar>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-14px leading-20px font-500 text-text">
                        {member.userName}
                      </span>
                      {isSelf && (
                        <Tag
                          variant="filled"
                          color="blue"
                          className="m-0! shrink-0! px-1.5! text-11px! leading-18px! font-500!"
                        >
                          我
                        </Tag>
                      )}
                      {isRecent && (
                        <Tag
                          variant="filled"
                          color="green"
                          className="m-0! shrink-0! px-1.5! text-11px! leading-18px! font-500!"
                        >
                          新增
                        </Tag>
                      )}
                    </span>
                    <span className="truncate text-12px leading-16px text-text-muted tabular-nums">
                      {member.ystId}
                    </span>
                  </div>
                  <Select<SystemRole, RoleOption>
                    variant="filled"
                    className="w-140px shrink-0 min-[480px]:w-144px"
                    aria-label={`${member.userName} 的角色`}
                    value={member.role}
                    options={roleOptions}
                    disabled={busy}
                    loading={updatingRole}
                    labelRender={({ value }) =>
                      typeof value === 'string' && Object.hasOwn(systemRoleLabels, value)
                        ? renderRoleItem(value as SystemRole)
                        : value
                    }
                    optionRender={({ data }) => renderRoleItem(data.value)}
                    onChange={(value) => {
                      if (value !== member.role && !busy) {
                        save.mutate({ people: [member], role: value, mode: 'update' });
                      }
                    }}
                  />
                  <Popconfirm
                    title={confirmCopy.title}
                    description={confirmCopy.description}
                    okText="移除"
                    cancelText="取消"
                    okButtonProps={{ danger: true }}
                    onOpenChange={(open) => {
                      setConfirmingId((previous) =>
                        open ? member.ystId : previous === member.ystId ? null : previous,
                      );
                    }}
                    onConfirm={() => remove.mutateAsync(member).catch(() => undefined)}
                  >
                    <Tooltip title="移除成员" open={isConfirming ? false : undefined}>
                      <Button
                        color="danger"
                        variant={isConfirming ? 'filled' : 'text'}
                        aria-label={`移除 ${member.userName}`}
                        disabled={busy}
                        loading={removingMember}
                        className={`w-32px! shrink-0 px-0! ${
                          isConfirming
                            ? ''
                            : 'text-text-muted! hover:text-danger! focus-visible:text-danger!'
                        }`}
                        icon={<span className="i-lucide-user-minus size-16px" aria-hidden="true" />}
                      />
                    </Tooltip>
                  </Popconfirm>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Modal>
  );
}
