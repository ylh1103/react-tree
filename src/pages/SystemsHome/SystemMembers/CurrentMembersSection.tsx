/** 当前成员列表区域：负责人数统计、超阈值角色与关键字筛选栏、加载骨架屏与空态切换。 */
import { useId, type RefObject } from 'react';
import { Button, ConfigProvider, Empty, Input, Segmented, Skeleton } from 'antd';
import type { SystemMember, SystemRole } from '@/types/systems';
import { systemRoleLabels, systemRoleOrder, systemRoleTags } from '@/utils/systemRoles';
import MemberListItem from './MemberListItem';
import { useRoleColors } from './useRoleColors';
import type { MemberFilters, RoleFilter } from './useSystemMembers';

const memberSkeletonRows = [
  { nameWidth: 'w-72px!', idWidth: 'w-56px!' },
  { nameWidth: 'w-96px!', idWidth: 'w-52px!' },
  { nameWidth: 'w-64px!', idWidth: 'w-60px!' },
] as const;

const filterSegmentedTheme = {
  components: {
    Segmented: {
      controlHeight: 30,
      trackBg: 'var(--color-sidebar)',
      trackPadding: 2,
      itemColor: 'var(--color-text-secondary)',
      itemSelectedBg: 'var(--color-settings-surface)',
      itemSelectedColor: 'var(--color-surface-text)',
    },
  },
} as const;

export default function CurrentMembersSection({
  listRef,
  isPending,
  totalCount,
  filteredMembers,
  roleCounts,
  recentSet,
  currentUserYstId,
  filters,
  busy,
  isMemberActionPending,
  onChangeRole,
  onRemove,
}: {
  listRef: RefObject<HTMLUListElement | null>;
  isPending: boolean;
  totalCount: number;
  filteredMembers: SystemMember[];
  roleCounts: Record<SystemRole, number>;
  recentSet: ReadonlySet<string>;
  currentUserYstId: string | null;
  filters: MemberFilters | null;
  busy: boolean;
  isMemberActionPending: (ystId: string) => boolean;
  onChangeRole: (member: SystemMember, role: SystemRole) => void;
  onRemove: (member: SystemMember) => Promise<unknown>;
}) {
  const memberMenuId = useId();
  const { roleIconColors } = useRoleColors();
  // 启用筛选时预留固定高度，避免筛选结果变少或为空时居中的弹窗重新定位。
  const resultsHeight = filters ? 'h-[min(324px,44vh)]' : '';

  return (
    <section aria-label="当前成员">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="m-0 inline-flex items-center gap-1.5 text-14px font-600 leading-20px text-text">
          <span>当前成员</span>
          {!isPending && totalCount > 0 && (
            <span className="inline-flex h-18px items-center rounded-full bg-watermark px-2 text-11px font-600 leading-none text-text-secondary tabular-nums [html[data-theme=dark]_&]:bg-white/10">
              {totalCount}
            </span>
          )}
        </h3>
        {!isPending && filters?.isActive && (
          <span className="text-12px leading-18px text-text-muted tabular-nums">
            筛选出 {filteredMembers.length} / {totalCount} 人
          </span>
        )}
      </div>

      {!isPending && filters && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <ConfigProvider theme={filterSegmentedTheme}>
              <Segmented<RoleFilter>
                aria-label="按角色筛选当前成员"
                value={filters.role}
                onChange={filters.onRoleChange}
                className="border border-solid border-border-subtle [&_.ant-segmented-item-label]:px-2.5! [&_.ant-segmented-item-label]:text-13px [&_.ant-segmented-item-selected]:font-500 [&_.ant-segmented-item-selected]:shadow-none! [&_.ant-segmented-thumb]:shadow-none!"
                options={[
                  {
                    value: 'all',
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <span>全部</span>
                        <span className="text-12px text-text-muted tabular-nums">{totalCount}</span>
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
            value={filters.keyword}
            onChange={(event) => filters.onKeywordChange(event.target.value)}
            prefix={
              <span className="i-lucide-search size-14px text-text-muted" aria-hidden="true" />
            }
            className="w-full! min-[640px]:w-208px!"
          />
        </div>
      )}

      {isPending ? (
        <div
          aria-busy="true"
          aria-label="正在加载成员列表"
          className="divide-x-0 divide-y divide-solid divide-border-subtle overflow-hidden rounded-ui border border-solid border-border-subtle bg-surface"
        >
          {memberSkeletonRows.map((row, index) => (
            <div key={index} className="flex items-center gap-3 px-3.5 py-2.5" aria-hidden="true">
              <Skeleton.Avatar active size={36} shape="circle" className="leading-none!" />
              <div className="flex h-38px min-w-0 flex-1 flex-col justify-center gap-1.5">
                <Skeleton.Input
                  active
                  size="small"
                  className={`${row.nameWidth} leading-none! [&_.ant-skeleton-input]:h-14px! [&_.ant-skeleton-input]:min-w-0! [&_.ant-skeleton-input]:w-full!`}
                />
                <Skeleton.Input
                  active
                  size="small"
                  className={`${row.idWidth} leading-none! [&_.ant-skeleton-input]:h-11px! [&_.ant-skeleton-input]:min-w-0! [&_.ant-skeleton-input]:w-full!`}
                />
              </div>
              <Skeleton.Avatar
                active
                size={24}
                shape="square"
                className="mr-1 shrink-0 leading-none! [&_.ant-skeleton-avatar]:rounded-control!"
              />
            </div>
          ))}
        </div>
      ) : totalCount === 0 ? (
        <div className="rounded-ui border border-solid border-border-subtle bg-surface py-8">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            className="m-0!"
            description="暂无系统成员，可在上方搜索并添加"
          />
        </div>
      ) : filters && filteredMembers.length === 0 ? (
        <div
          className={`${resultsHeight} box-border flex flex-col items-center gap-3 overflow-y-auto overscroll-contain rounded-ui border border-solid border-border-subtle bg-surface py-3`}
        >
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            className="mx-0! mt-auto! mb-0! shrink-0"
            description={filters.emptyDescription}
          />
          <Button size="small" className="mb-auto shrink-0" onClick={filters.onClear}>
            清除筛选
          </Button>
        </div>
      ) : (
        <ul
          ref={listRef}
          className={`${resultsHeight ? `${resultsHeight} overflow-y-auto overscroll-contain [scrollbar-width:thin]` : 'overflow-hidden'} m-0 box-border list-none divide-x-0 divide-y divide-solid divide-border-subtle rounded-ui border border-solid border-border-subtle bg-surface p-0`}
        >
          {filteredMembers.map((member) => (
            <MemberListItem
              key={member.ystId}
              member={member}
              menuId={`${memberMenuId}-${member.ystId}`}
              isSelf={Boolean(currentUserYstId && member.ystId === currentUserYstId)}
              isRecent={recentSet.has(member.ystId)}
              isLastOwner={member.role === 'R' && roleCounts.R <= 1}
              busy={busy}
              loading={isMemberActionPending(member.ystId)}
              onChangeRole={onChangeRole}
              onRemove={onRemove}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
