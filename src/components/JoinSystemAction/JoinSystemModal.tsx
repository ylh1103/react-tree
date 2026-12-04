/** 选择申请角色、生成分享链接并展示系统负责人。 */
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Input,
  Modal,
  Radio,
  Space,
  Tag,
  Tooltip,
  theme,
  type InputRef,
} from 'antd';
import { useHref } from 'react-router';
import { OverlayScroll } from '@/components/OverlayScroll';
import PersonChatButton from '@/components/PersonChatButton';
import { useAppSelector } from '@/store/hooks';
import type { SystemJoinTarget, SystemRole } from '@/types/systems';
import { systemJoinRequestPath } from '@/utils/systemJoinLink';
import {
  getSystemRolePalette,
  systemRoleDescriptions,
  systemRoleLabels,
  systemRoleTags,
} from '@/utils/systemRoles';
import { peopleList } from '@/utils/systemPeople';

const roleOptions = (Object.keys(systemRoleLabels) as SystemRole[]).map((value) => ({
  value,
  label: systemRoleLabels[value],
  description: systemRoleDescriptions[value],
  icon: systemRoleTags[value].icon,
}));

const riskTagColors: Partial<Record<string, string>> = {
  A: 'red',
  B: 'orange',
  C: 'cyan',
  D: 'purple',
};

const metaTagClass =
  'm-0! inline-flex! h-20px! shrink-0! items-center rounded-full! bg-surface! px-1.5! text-11px! leading-none! font-600!';

/** 组织契约为“编号/名称”；只移除首个编号段，兼容名称本身包含斜线。 */
function extractOrgName(value?: string) {
  const trimmed = value?.trim();
  if (!trimmed) return '';
  const separator = trimmed.indexOf('/');
  return (separator < 0 ? trimmed : trimmed.slice(separator + 1)).trim();
}

export default function JoinSystemModal({
  open,
  system,
  onClose,
}: {
  open: boolean;
  system: SystemJoinTarget;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const rolePalette = getSystemRolePalette(token);
  const ystId = useAppSelector((state) => state.user.userInfo?.ystId);
  const userName = useAppSelector((state) => state.user.userInfo?.userName)?.trim();
  const [role, setRole] = useState<SystemRole>('D');
  const [copied, setCopied] = useState(false);
  const [linkFlashTick, setLinkFlashTick] = useState(0);
  const [linkHighlighted, setLinkHighlighted] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const linkInputRef = useRef<InputRef>(null);

  // 复制反馈 2 秒后恢复，切换角色会生成新链接，也同步重置。
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  // 角色切换后短时高亮链接输入框，帮助用户感知链接已同步更新。
  useEffect(() => {
    if (linkFlashTick === 0) return;
    const timer = window.setTimeout(() => setLinkHighlighted(false), 450);
    return () => window.clearTimeout(timer);
  }, [linkFlashTick]);

  const href = useHref(
    ystId && userName
      ? systemJoinRequestPath({
          ystId,
          userName,
          systemName: system.systemName,
          role,
        })
      : '.',
  );
  const shareHref = ystId && userName ? new URL(href, window.location.href).href : '';
  const owners = [
    ...new Map(peopleList(system.systemCharges).map((person) => [person.key, person])).values(),
  ];

  const archNo = system.systemArchNo?.trim();
  const riskGrade = system.sysRiskLevel?.trim().toUpperCase();
  const riskColor = riskGrade ? riskTagColors[riskGrade.charAt(0)] : undefined;
  const orgParts = [
    ...new Set([extractOrgName(system.ownRoom), extractOrgName(system.ownGroup)]),
  ].filter(Boolean);
  const orgLabel = orgParts.join(' / ');
  const selectedRoleLabel = systemRoleLabels[role];

  function resetModalState() {
    setRole('D');
    setCopied(false);
    setLinkFlashTick(0);
    setLinkHighlighted(false);
    setLiveAnnouncement('');
  }

  function handleRoleChange(nextRole: SystemRole) {
    setRole(nextRole);
    setCopied(false);
    setLinkHighlighted(true);
    setLinkFlashTick((tick) => tick + 1);
    setLiveAnnouncement(`已切换为${systemRoleLabels[nextRole]}角色，申请链接已更新`);
  }

  async function copyLink() {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(shareHref);
      setCopied(true);
      setLiveAnnouncement(`已复制${selectedRoleLabel}角色的申请链接`);
    } catch {
      // 剪贴板不可用（如非 HTTPS 环境）时自动选中输入框文本，减少用户手动拖选成本。
      linkInputRef.current?.focus();
      linkInputRef.current?.select();
      const warningText = '无法自动复制，已为你选中链接，请按 Ctrl/⌘+C 复制';
      setLiveAnnouncement(warningText);
      void message.warning(warningText);
    }
  }

  return (
    <Modal
      open={open}
      centered
      width="min(580px, calc(100vw - 32px))"
      title={<span className="text-18px font-600 text-text">申请加入系统</span>}
      onCancel={onClose}
      afterClose={resetModalState}
      footer={null}
      classNames={{ body: 'pt-3!' }}
    >
      <div className="grid min-w-0 gap-5">
        <section
          aria-label="申请系统"
          className="flex min-w-0 items-center gap-3 rounded-ui border border-solid border-border-subtle bg-sidebar px-3.5 py-3"
        >
          <span
            className="flex size-40px shrink-0 items-center justify-center rounded-control bg-hover text-accent-text"
            aria-hidden="true"
          >
            <span className="i-lucide-layers size-18px" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="min-w-0 break-all text-15px font-600 leading-22px text-text">
                {system.systemName}
              </span>
              {archNo && (
                <Tag
                  variant="outlined"
                  className={`${metaTagClass} max-w-full border-accent-border! text-accent-text!`}
                  title={`子系统编码 ${archNo}`}
                >
                  <span className="truncate font-mono">{archNo}</span>
                </Tag>
              )}
              {riskGrade && (
                <Tag
                  variant="outlined"
                  color={riskColor}
                  className={metaTagClass}
                  title={`系统重要性等级 ${riskGrade} 级`}
                >
                  {riskGrade} 级
                </Tag>
              )}
            </div>
            {(system.systemChineseName || orgLabel) && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-12px leading-18px text-text-secondary">
                {system.systemChineseName && (
                  <span className="[overflow-wrap:anywhere]">{system.systemChineseName}</span>
                )}
                {system.systemChineseName && orgLabel && (
                  <span className="text-text-muted" aria-hidden="true">
                    ·
                  </span>
                )}
                {orgLabel && (
                  <span className="inline-flex min-w-0 items-center gap-1 text-text-muted">
                    <span className="i-lucide-building-2 size-12px shrink-0" aria-hidden="true" />
                    <span className="[overflow-wrap:anywhere]">{orgLabel}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="grid gap-2.5" aria-labelledby="join-system-role-label">
          <h3 id="join-system-role-label" className="m-0 text-13px font-600 leading-20px text-text">
            申请角色
          </h3>
          <Radio.Group
            aria-labelledby="join-system-role-label"
            className="w-full"
            value={role}
            onChange={(event) => handleRoleChange(event.target.value)}
          >
            <div className="grid grid-cols-3 gap-3 [@media(max-width:500px)]:grid-cols-1">
              {roleOptions.map(({ value, label, description, icon }) => {
                const selected = role === value;
                return (
                  <Radio
                    key={value}
                    value={value}
                    classNames={{
                      icon: 'absolute! top-4.5! right-3.5! m-0! z-1',
                      label: 'flex! h-full w-full min-w-0 flex-col p-3.5! pt-3!',
                    }}
                    className={`relative m-0! flex! h-full w-full min-w-0 items-stretch! rounded-ui border border-solid p-0! after:hidden! transition-[border-color,background-color,box-shadow] duration-150 motion-reduce:transition-none has-[:focus-visible]:[outline-width:var(--focus-outline-width)] has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-accent-border has-[:focus-visible]:outline-offset-1 ${
                      selected
                        ? 'border-accent bg-hover shadow-[0_1px_4px_var(--color-tree-preview-shadow)]'
                        : 'border-border-subtle bg-surface hover:border-accent-border hover:bg-sidebar/60'
                    }`}
                  >
                    <span
                      className={`grid size-28px shrink-0 place-items-center rounded-control transition-[background-color,box-shadow] duration-150 motion-reduce:transition-none ${
                        selected ? 'shadow-[0_1px_3px_var(--color-tree-preview-shadow)]' : ''
                      }`}
                      style={{
                        background: selected
                          ? token.colorBgContainer
                          : rolePalette[value].background,
                        color: rolePalette[value].color,
                      }}
                      aria-hidden="true"
                    >
                      <span className={`${icon} size-16px`} />
                    </span>
                    <span className="mt-2.5 text-14px font-600 leading-20px text-text">
                      {label}
                    </span>
                    <span className="mt-1 text-12px font-400 leading-18px text-text-secondary [text-wrap:pretty]">
                      {description}
                    </span>
                  </Radio>
                );
              })}
            </div>
          </Radio.Group>
        </section>

        {shareHref ? (
          <section className="grid min-w-0 gap-2">
            <label htmlFor="join-system-link" className="text-13px font-600 leading-20px text-text">
              申请链接
            </label>
            <Space.Compact block>
              <Tooltip title={shareHref} placement="top" mouseEnterDelay={0.35}>
                <Input
                  ref={linkInputRef}
                  id="join-system-link"
                  readOnly
                  aria-describedby="join-system-link-help"
                  className={`h-36px! min-w-0 flex-1 truncate font-mono text-12px! transition-[border-color,background-color] duration-200 motion-reduce:transition-none ${
                    linkHighlighted
                      ? 'border-accent! bg-hover! text-text!'
                      : 'bg-sidebar! text-text-secondary!'
                  }`}
                  value={shareHref}
                  onFocus={(event) => event.target.select()}
                />
              </Tooltip>
              <Button
                type="primary"
                className="h-36px! min-w-104px! shrink-0 active:scale-[0.98] transition-transform duration-100 motion-reduce:transition-none"
                icon={
                  <span
                    className={`${copied ? 'i-lucide-check' : 'i-lucide-copy'} size-14px`}
                    aria-hidden="true"
                  />
                }
                onClick={() => void copyLink()}
              >
                {copied ? '已复制' : '复制链接'}
              </Button>
            </Space.Compact>
            <p id="join-system-link-help" className="m-0 text-12px leading-18px text-text-muted">
              {owners.length > 0
                ? '复制后请发送给下方系统负责人或平台管理员审批。'
                : '复制后请发送给平台管理员审批。'}
            </p>
            <span className="sr-only" role="status" aria-live="polite">
              {liveAnnouncement}
            </span>
          </section>
        ) : (
          <Alert showIcon type="warning" title="当前账号缺少姓名或 ystId，无法生成申请链接。" />
        )}

        <section className="grid min-w-0 gap-2.5" aria-labelledby="join-system-owner-label">
          <h3
            id="join-system-owner-label"
            className="m-0 flex items-center gap-2 text-13px font-600 leading-20px text-text"
          >
            系统负责人
            <span className="rounded-full bg-sidebar px-2 py-0.5 text-11px font-500 leading-16px text-text-secondary tabular-nums">
              {owners.length}
            </span>
          </h3>
          {owners.length ? (
            <OverlayScroll direction="vertical" label="系统负责人" className="max-h-192px">
              <ul
                aria-labelledby="join-system-owner-label"
                className={`m-0 grid list-none gap-2.5 p-1 ${
                  owners.length === 1
                    ? 'grid-cols-1'
                    : 'grid-cols-2 [@media(max-width:440px)]:grid-cols-1'
                }`}
              >
                {owners.map(({ key, name, id, initial }) => (
                  <li key={key} className="min-w-0 max-w-full">
                    <PersonChatButton name={name} id={id} initial={initial} />
                  </li>
                ))}
              </ul>
            </OverlayScroll>
          ) : (
            <p className="m-0 flex items-center gap-2 rounded-control border border-dashed border-border-subtle bg-sidebar/60 px-3 py-2.5 text-12px leading-18px text-text-secondary">
              <span
                className="i-lucide-info size-14px shrink-0 text-text-muted"
                aria-hidden="true"
              />
              <span>暂无系统负责人，请复制申请链接联系平台管理员审批。</span>
            </p>
          )}
        </section>
      </div>
    </Modal>
  );
}
