/**
 * 添加成员区域：负责一事通人员检索、待添加胶囊暂存、目标角色选择与批量提交。
 * 收起下拉时保留当前搜索关键字与结果列表，仅在主动清空或提交成功后重置。
 */
import { useState } from 'react';
import { CloseCircleFilled } from '@ant-design/icons';
import { Avatar, Button, Empty, Select, Space, Tag, Tooltip } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useDebounce } from 'ahooks';
import { personSearchOptions } from '@/queries/systems';
import type { PersonCandidate, SystemMember, SystemRole } from '@/types/systems';
import { systemRoleLabels, systemRoleOrder, systemRoleTags } from '@/utils/systemRoles';
import { systemAvatarTone } from '../systemAppearance';
import { useRoleColors } from './useRoleColors';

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

const roleOptions: RoleOption[] = systemRoleOrder.map((role) => ({
  value: role,
  label: systemRoleLabels[role],
}));

/** 室组信息过长，仅展示末两级，完整路径放在提示中。 */
function shortOrg(orgName: string) {
  return orgName.split('/').filter(Boolean).slice(-2).join(' / ');
}

export default function AddMembersSection({
  memberById,
  busy,
  adding,
  onSearchPopupOpenChange,
  onAdd,
}: {
  memberById: ReadonlyMap<string, SystemMember>;
  busy: boolean;
  adding: boolean;
  onSearchPopupOpenChange: (open: boolean) => void;
  onAdd: (people: PersonCandidate[], role: SystemRole) => Promise<boolean>;
}) {
  const { roleIconColors } = useRoleColors();
  const [keyword, setKeyword] = useState('');
  const [popupOpen, setPopupOpen] = useState(false);
  const [pickedList, setPickedList] = useState<PersonCandidate[]>([]);
  const [newRole, setNewRole] = useState<SystemRole>('D');

  const trimmedKeyword = keyword.trim();
  const delayedKeyword = useDebounce(trimmedKeyword, { wait: 300 });
  const searchKey = trimmedKeyword === delayedKeyword ? delayedKeyword : '';
  const search = useQuery({ ...personSearchOptions(searchKey), enabled: !!searchKey });

  // 已成为系统成员的人员自动从待添加列表中剔除，避免外部刷新后重复提交。
  const selectedCandidates = pickedList.filter((person) => !memberById.has(person.ystId));
  const pickedIdSet = new Set(selectedCandidates.map((person) => person.ystId));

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

  const searching = Boolean(trimmedKeyword) && (!searchKey || search.isFetching);
  // 空输入点击聚焦时不弹出空白提示层遮挡下方成员列表，输入关键字后再展开检索弹层。
  const mergedPopupOpen = popupOpen && Boolean(trimmedKeyword);

  function updateSearchPopup(nextOpen: boolean, nextKeyword = keyword) {
    setPopupOpen(nextOpen);
    onSearchPopupOpenChange(nextOpen && Boolean(nextKeyword.trim()));
  }

  function handleSelectCandidate(ystId: string, option: CandidateOption) {
    if (pickedIdSet.has(ystId)) {
      setPickedList((previous) => previous.filter((item) => item.ystId !== ystId));
      return;
    }
    setPickedList((previous) => [...previous, option.person]);
  }

  async function handleSubmit() {
    if (!selectedCandidates.length || busy) return;
    const ok = await onAdd(selectedCandidates, newRole);
    if (ok) {
      setPickedList([]);
      setKeyword('');
      updateSearchPopup(false, '');
    }
  }

  return (
    <section aria-label="添加成员" className="mb-6">
      <div className="mb-2 flex items-center gap-1">
        <h3 className="m-0 text-14px font-600 leading-20px text-text">添加成员</h3>
        <Tooltip title="ODC 用户需先登录一次平台，才能通过一事通搜索到">
          <button
            type="button"
            aria-label="人员搜索说明"
            className="inline-flex size-18px cursor-help items-center justify-center rounded-full border-0 bg-transparent p-0 text-text-muted transition-colors duration-150 motion-reduce:transition-none hover:text-text-secondary layout-focus"
          >
            <span className="i-lucide-circle-help size-13.5px" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>

      <div className="flex flex-col gap-2 min-[520px]:flex-row min-[520px]:items-center">
        <Space.Compact className="w-full min-w-0 min-[520px]:flex-1">
          <Select<string[], CandidateOption>
            mode="multiple"
            aria-label="搜索待添加成员"
            value={[]}
            open={mergedPopupOpen}
            getPopupContainer={(trigger) =>
              trigger.closest('.ant-modal-container') ?? document.body
            }
            onKeyDown={(event) => {
              if (event.key === 'Escape' && mergedPopupOpen) {
                event.stopPropagation();
                updateSearchPopup(false);
              }
            }}
            onOpenChange={(nextOpen) => updateSearchPopup(nextOpen)}
            showSearch={{
              filterOption: false,
              searchValue: keyword,
              onSearch: (next) => {
                setKeyword(next);
                updateSearchPopup(Boolean(next.trim()), next);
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
            allowClear={{ label: '清空搜索关键字', clearIcon: <CloseCircleFilled /> }}
            onClear={() => {
              setKeyword('');
              updateSearchPopup(false, '');
            }}
            classNames={{
              clear: 'opacity-100! layout-focus',
              content: keyword && !adding ? 'me-4!' : undefined,
            }}
            menuItemSelectedIcon={null}
            className="min-w-0 flex-1"
            placeholder="搜索姓名、一事通号或室组"
            options={candidateOptions}
            disabled={adding}
            onSelect={handleSelectCandidate}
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
                  description={
                    <span className="flex flex-col gap-0.5">
                      <span>未找到匹配人员</span>
                      <span className="text-12px text-text-muted">
                        ODC 用户需先登录一次平台才可搜索到
                      </span>
                    </span>
                  }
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
                    size={28}
                    className={`${systemAvatarTone} shrink-0 text-12px! ${data.existingRole ? 'opacity-60' : ''}`}
                    aria-hidden="true"
                  >
                    {Array.from(data.person.userName)[0]}
                  </Avatar>
                  <div
                    className={`flex min-w-0 flex-1 flex-col ${data.existingRole ? 'opacity-65' : ''}`}
                  >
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
                      variant="outlined"
                      color={systemRoleTags[data.existingRole].color}
                      className={`m-0! shrink-0! rounded-full! px-2! text-11px! leading-18px! font-500! ${!systemRoleTags[data.existingRole].color ? 'text-text-secondary!' : ''}`}
                    >
                      已是{systemRoleLabels[data.existingRole]}
                    </Tag>
                  ) : isPicked ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-hover px-2 py-0.5 text-12px leading-18px font-500 text-accent-text">
                      <span className="i-lucide-check size-12px" aria-hidden="true" />
                      已选
                    </span>
                  ) : null}
                </div>
              );
            }}
          />
          <Select<SystemRole, RoleOption>
            aria-label="新成员角色"
            className="w-116px shrink-0 min-[480px]:w-124px"
            popupMatchSelectWidth={false}
            getPopupContainer={(trigger) =>
              trigger.closest('.ant-modal-container') ?? document.body
            }
            value={newRole}
            options={roleOptions}
            disabled={adding}
            labelRender={({ value }) =>
              typeof value === 'string' && Object.hasOwn(systemRoleLabels, value)
                ? systemRoleLabels[value as SystemRole]
                : value
            }
            optionRender={({ data }) => (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`${systemRoleTags[data.value].icon} size-14px shrink-0`}
                  style={{ color: roleIconColors[data.value] }}
                  aria-hidden="true"
                />
                <span>{systemRoleLabels[data.value]}</span>
              </span>
            )}
            onChange={setNewRole}
          />
        </Space.Compact>

        <Button
          type="primary"
          className="w-full shrink-0 tabular-nums min-[520px]:w-auto"
          disabled={selectedCandidates.length === 0 || (busy && !adding)}
          loading={adding}
          onClick={() => void handleSubmit()}
        >
          {selectedCandidates.length > 0 ? `添加 (${selectedCandidates.length})` : '添加'}
        </Button>
      </div>

      {selectedCandidates.length > 0 && (
        <div className="mt-2.5 flex items-start gap-1.5">
          <ul
            aria-label="待添加成员"
            className="m-0 flex max-h-88px min-w-0 list-none flex-wrap items-center gap-1.5 overflow-y-auto overscroll-contain p-0 [scrollbar-width:thin]"
          >
            {selectedCandidates.map((person) => (
              <li key={person.ystId} className="min-w-0 max-w-full">
                <Tag
                  variant="filled"
                  disabled={adding}
                  title={`${person.userName} (${person.ystId})${person.orgName ? ` · ${person.orgName}` : ''}`}
                  closable={adding ? false : { 'aria-label': `取消选择 ${person.userName}` }}
                  onClose={(event) => {
                    event.preventDefault();
                    setPickedList((previous) =>
                      previous.filter((item) => item.ystId !== person.ystId),
                    );
                  }}
                  className="m-0! inline-flex! h-26px! max-w-full! items-center gap-1.5 rounded-full! bg-[#f0f5fa]! py-0! pr-2! pl-2.5! text-13px! leading-none! [html[data-theme=dark]_&]:bg-[#3e4356]!"
                  classNames={{
                    close:
                      'ms-0! inline-flex size-16px items-center justify-center rounded-full text-10px! text-text-muted! transition-colors duration-150 motion-reduce:transition-none hover:bg-black/6 hover:text-text! [html[data-theme=dark]_&]:hover:bg-white/12 layout-focus',
                  }}
                >
                  <span className="truncate font-500 leading-20px text-text">
                    {person.userName}
                  </span>
                  <span className="shrink-0 text-12px leading-20px text-text-secondary tabular-nums">
                    {person.ystId}
                  </span>
                </Tag>
              </li>
            ))}
          </ul>
          {selectedCandidates.length > 1 && (
            <Button
              type="text"
              size="small"
              disabled={adding}
              onClick={() => setPickedList([])}
              className="h-26px! shrink-0 rounded-full! px-2.5! text-12px! text-text-secondary! hover:bg-[#f0f5fa]! hover:text-danger! [html[data-theme=dark]_&]:hover:bg-[#3e4356]!"
            >
              清空
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
