/** 新增与编辑共享纵向表单；目录结果随当前输入派生，避免切换类型或快速输入时使用旧响应。 */
import { useId, useState, type ReactNode } from 'react';
import { Alert, Button, Checkbox, Form, Input, Modal, Skeleton, Tag, theme } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebounce } from 'ahooks';
import { createSystem, updateSystem } from '@/api/systems';
import { ftcSubsystemOptions, subsystemMetadataOptions } from '@/queries/systems';
import { useAppSelector } from '@/store/hooks';
import type { SystemInfo } from '@/types/systems';
import { peopleList } from '@/utils/systemPeople';
import { riskLevelAppearance } from '../systemAppearance';

interface FormValues {
  isFtc: boolean;
  systemName: string;
  systemArchNo: string;
}

// 新增名称随系统类型限制长度；编辑名称不可改，仅校验历史数据格式（允许小数点）。
const ftcNamePattern = /^[a-z0-9_-]{1,3}$/i;
const editNamePattern = /^[a-z0-9_.-]+$/i;
const archCodePattern = /^[a-z0-9_.]{1,100}$/i;
// 紧凑无头像胶囊单行可稳定容纳 4 人与“+N 人”按钮；超出 4 人默认折叠。
const ownerPreviewLimit = 4;

export default function SystemManagementModal({
  system,
  onClose,
  onSaved,
}: {
  system?: SystemInfo;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form] = Form.useForm<FormValues>();
  const [descriptionDraft, setDescriptionDraft] = useState<string>();
  const watchedFtc = Form.useWatch('isFtc', form) ?? true;
  const isFtc = system ? (system.isFtc ?? false) : watchedFtc;
  const systemName = Form.useWatch('systemName', form) ?? system?.systemName ?? '';
  const typedCode = (Form.useWatch('systemArchNo', form) ?? system?.systemArchNo ?? '').trim();
  const userName = useAppSelector((state) => state.user.userInfo?.userName);
  const employeeId = useAppSelector((state) => state.user.userInfo?.employeeId);

  const lookupName =
    !system && isFtc && ftcNamePattern.test(systemName.trim())
      ? systemName.trim().toUpperCase()
      : '';
  const delayedName = useDebounce(lookupName, { wait: 300 });
  const nameKey = lookupName === delayedName ? lookupName : '';
  const ftc = useQuery({ ...ftcSubsystemOptions(nameKey), enabled: !!nameKey });
  const code = !system && isFtc ? (ftc.data?.systemArchNo ?? '') : typedCode;
  const savedCode = !!system && code === system.systemArchNo;
  const lookupCode = savedCode || !archCodePattern.test(code) ? '' : code;
  const delayedCode = useDebounce(lookupCode, { wait: 300 });
  const codeKey = lookupCode === delayedCode ? lookupCode : '';
  const metadata = useQuery({ ...subsystemMetadataOptions(codeKey), enabled: !!codeKey });
  const record = savedCode ? system : metadata.data;
  const directoryMatched = Boolean(code && (savedCode || metadata.data));
  // 查询为空时清空目录资料，不沿用旧响应。
  const shownRecord = directoryMatched ? record : undefined;
  // 手动输入优先于在途查询；切换查询来源时重新使用对应目录描述。
  const systemDesc = descriptionDraft ?? shownRecord?.systemDesc ?? '';
  const lookupError = ftc.error ?? metadata.error;
  const waiting =
    (!!lookupName && (!nameKey || ftc.isPending)) ||
    (!!lookupCode && (!codeKey || metadata.isPending));
  const missingProduct = !!nameKey && ftc.isSuccess && !ftc.data;
  const missingCode = !!codeKey && metadata.isSuccess && !metadata.data;
  // 架构办编码必须查询到目录资料；为空、格式不合法或查询为空均不可提交。
  const canSubmit = !waiting && !lookupError && directoryMatched && archCodePattern.test(code);

  const owners = uniquePeople(
    system ? system.systemCharges : [userName, employeeId].filter(Boolean).join('/'),
  );
  const approvers = uniquePeople(system?.approverCharge);

  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const input = { systemArchNo: code, systemDesc };
      return system
        ? updateSystem(system.systemName, input)
        : createSystem({ ...input, systemName: values.systemName, isFtc: values.isFtc });
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['systems'] }),
        ...(system
          ? [client.invalidateQueries({ queryKey: ['system-access', system.systemName] })]
          : []),
      ]);
      onSaved();
    },
  });

  // 始终保留空节点占位，避免动态挂载 suffix 引发输入框重挂载失焦与控制台告警。
  const codeStatusSuffix = waiting ? (
    <span
      className="i-lucide-loader-circle size-14px text-accent-text animate-spin motion-reduce:animate-none"
      aria-hidden="true"
    />
  ) : missingProduct || missingCode ? (
    <span className="i-lucide-circle-alert size-14px text-danger" aria-hidden="true" />
  ) : directoryMatched ? (
    <span className="i-lucide-circle-check size-14px text-success" aria-hidden="true" />
  ) : (
    <span className="hidden" aria-hidden="true" />
  );

  const ftcCodeExtra = missingProduct
    ? undefined
    : waiting
      ? '正在匹配编码并查询系统信息…'
      : directoryMatched
        ? '已自动匹配编码并带出系统信息'
        : '按产品代码自动匹配并带出系统信息';

  const archCodeExtra = missingCode
    ? undefined
    : isFtc
      ? 'FTC 产品编码已自动绑定，不可修改'
      : waiting
        ? '正在查询系统信息…'
        : directoryMatched && !savedCode
          ? '已查询并自动带出系统信息'
          : '填写后自动查询并带出系统信息';

  return (
    <Modal
      open
      centered
      width="min(620px, calc(100vw - 32px))"
      title={<span className="text-18px font-600">{system ? '系统管理' : '新增系统'}</span>}
      okText={system ? '保存' : '提交新系统创建申请'}
      cancelText="取消"
      onCancel={() => {
        if (!mutation.isPending) onClose();
      }}
      mask={{ closable: !mutation.isPending }}
      closable={!mutation.isPending}
      keyboard={!mutation.isPending}
      cancelButtonProps={{ disabled: mutation.isPending }}
      okButtonProps={{ disabled: !canSubmit }}
      confirmLoading={mutation.isPending}
      onOk={() => form.submit()}
      classNames={{ body: 'pt-2.5!', footer: 'mt-4!' }}
    >
      {mutation.error && (
        <Alert className="mb-4!" type="error" showIcon title={mutation.error.message} />
      )}
      {lookupError && (
        <Alert
          className="mb-4!"
          type="error"
          showIcon
          title={lookupError.message}
          action={
            <Button
              size="small"
              onClick={() => void (ftc.error ? ftc.refetch() : metadata.refetch())}
            >
              重试
            </Button>
          }
        />
      )}
      <Form
        form={form}
        layout="vertical"
        requiredMark
        classNames={{
          root: '[&_.ant-input-disabled:not(.ant-input-status-error)]:border-border-subtle! [&_.ant-input-affix-wrapper-disabled:not(.ant-input-affix-wrapper-status-error)]:border-border-subtle!',
          label: 'pb-1.5! font-500',
          extra: 'mt-1! text-12px! leading-18px!',
          helpItem: 'text-12px! leading-18px!',
        }}
        initialValues={{
          isFtc: system ? (system.isFtc ?? false) : true,
          systemName: system?.systemName ?? '',
          systemArchNo: system?.systemArchNo ?? '',
        }}
        disabled={mutation.isPending}
        onValuesChange={(changed: Partial<FormValues>) => {
          // 切换系统类型时重置名称与编码，避免沿用另一类型的输入。
          if (changed.isFtc !== undefined) form.resetFields(['systemName', 'systemArchNo']);
          if (
            changed.isFtc !== undefined ||
            (changed.systemArchNo !== undefined && changed.systemArchNo.trim() !== typedCode) ||
            (isFtc &&
              changed.systemName !== undefined &&
              changed.systemName.toUpperCase() !== systemName.toUpperCase())
          ) {
            setDescriptionDraft(undefined);
          }
          if (mutation.isError) mutation.reset();
        }}
        onFinish={(values) => {
          if (canSubmit && !mutation.isPending) mutation.mutate(values);
        }}
      >
        <div className="sr-only" role="status">
          {waiting ? '正在查询系统信息' : ''}
        </div>

        <div className="grid grid-cols-1 gap-x-4 min-[520px]:grid-cols-2">
          <Form.Item
            className="mb-3! min-[520px]:col-span-2 [&_.ant-form-item-control-input]:min-h-26px!"
            name="isFtc"
            label="系统类型"
            valuePropName="checked"
          >
            <Checkbox disabled={!!system}>
              <span className="text-text">FTC 金融交易云产品</span>
              <span className="ml-2 text-12px text-text-secondary">
                {system ? '系统创建后类型不可修改' : '勾选后按 3 位产品代码自动匹配编码'}
              </span>
            </Checkbox>
          </Form.Item>

          <Form.Item
            className="mb-3.5!"
            name="systemName"
            label="系统名称"
            validateFirst
            extra={
              system
                ? '系统名称创建后不可修改'
                : isFtc
                  ? '请填写 3 位产品代码，如 CAC'
                  : '请输入 10 字符以内有意义的系统英文名'
            }
            rules={[
              { required: true, whitespace: true, message: '请输入系统名称' },
              system
                ? {
                    pattern: editNamePattern,
                    message: '仅支持英文、数字、下划线、短横线和小数点',
                  }
                : {
                    pattern: /^[a-z0-9_-]+$/i,
                    message: '仅支持英文、数字、下划线和短横线',
                  },
              ...(system ? [] : [{ max: isFtc ? 3 : 10, message: `最多 ${isFtc ? 3 : 10} 位` }]),
            ]}
          >
            <Input
              allowClear={!system}
              disabled={!!system}
              maxLength={system ? undefined : isFtc ? 3 : 10}
              showCount={!system}
              placeholder={isFtc ? '如 CAC' : '如 ParamPlat'}
              classNames={system ? { input: 'text-text-secondary!' } : undefined}
            />
          </Form.Item>

          {!system && isFtc ? (
            <Form.Item
              className="mb-3.5!"
              label="架构办子系统编码"
              required
              htmlFor="ftc-subsystem-code"
              extra={ftcCodeExtra}
              help={missingProduct ? '未找到该 FTC 产品，请检查产品代码' : undefined}
              validateStatus={missingProduct ? 'error' : undefined}
            >
              <Input
                id="ftc-subsystem-code"
                disabled
                value={code}
                placeholder="输入有效系统名称后自动填入"
                suffix={codeStatusSuffix}
                classNames={code ? { input: 'text-text-secondary!' } : undefined}
              />
            </Form.Item>
          ) : (
            <Form.Item
              className="mb-3.5!"
              name="systemArchNo"
              label="架构办子系统编码"
              validateFirst
              extra={archCodeExtra}
              help={missingCode ? '未找到该子系统编码，请检查后重试' : undefined}
              validateStatus={missingCode ? 'error' : undefined}
              rules={[
                { required: true, whitespace: true, message: '请输入架构办子系统编码' },
                { max: 100, message: '最多 100 位' },
                { pattern: /^[a-z0-9_.]+$/i, message: '仅支持英文、数字、下划线和小数点' },
              ]}
            >
              <Input
                disabled={isFtc}
                allowClear={!isFtc}
                maxLength={100}
                placeholder="如 LL57.CAC"
                classNames={isFtc ? { input: 'text-text-secondary!' } : undefined}
                suffix={
                  isFtc ? (
                    <span className="i-lucide-lock size-14px text-text-muted" aria-hidden="true" />
                  ) : (
                    codeStatusSuffix
                  )
                }
              />
            </Form.Item>
          )}

          <Form.Item className="mb-3.5!" label="系统中文名">
            <ReadonlyField loading={waiting}>
              {shownRecord?.systemChineseName ? (
                <span className="truncate text-text" title={shownRecord.systemChineseName}>
                  {shownRecord.systemChineseName}
                </span>
              ) : (
                <span className="text-text-muted">{directoryMatched ? '—' : '自动带出'}</span>
              )}
            </ReadonlyField>
          </Form.Item>

          <Form.Item className="mb-3.5!" label="系统重要性等级">
            <ReadonlyField loading={waiting}>
              {shownRecord?.sysRiskLevel ? (
                <RiskBadge level={shownRecord.sysRiskLevel} />
              ) : (
                <span className="text-text-muted">{directoryMatched ? '未分级' : '自动带出'}</span>
              )}
            </ReadonlyField>
          </Form.Item>

          <Form.Item className="mb-3.5!" label="科室">
            <ReadonlyField loading={waiting}>
              <OrganizationValue value={shownRecord?.ownRoom} matched={directoryMatched} />
            </ReadonlyField>
          </Form.Item>

          <Form.Item className="mb-3.5!" label="室组">
            <ReadonlyField loading={waiting}>
              <OrganizationValue value={shownRecord?.ownGroup} matched={directoryMatched} />
            </ReadonlyField>
          </Form.Item>

          <Form.Item
            className="mb-3.5! min-[520px]:col-span-2"
            label="系统描述"
            htmlFor="system-description"
          >
            <Input.TextArea
              id="system-description"
              autoSize={{ minRows: 2, maxRows: 4 }}
              value={systemDesc}
              placeholder="请输入系统用途、核心业务范围等"
              onChange={(event) => {
                setDescriptionDraft(event.target.value);
                if (mutation.isError) mutation.reset();
              }}
            />
          </Form.Item>

          <PeopleFormItem
            className={system ? 'mb-3.5!' : 'mb-0!'}
            label="系统负责人"
            people={owners}
            emptyText="—"
            collapsible
          />
          {system && (
            <PeopleFormItem
              className="mb-0!"
              label="指定审批人"
              tooltip="低风险提权场景可指定审批人，未指定时默认由组长审批。如需修改，请联系平台人员。"
              people={approvers}
              emptyText="默认由组长审批"
            />
          )}
        </div>
      </Form>
    </Modal>
  );
}

/** 只读字段采用与禁用输入框同表面色的表单框，加载时原地渲染骨架避免高度跳动。 */
function ReadonlyField({ loading, children }: { loading: boolean; children: ReactNode }) {
  const { token } = theme.useToken();
  return (
    <div
      style={{ backgroundColor: token.colorBgContainerDisabled }}
      className="box-border flex h-32px min-w-0 items-center rounded-control border border-solid border-border-subtle px-11px text-14px leading-22px"
    >
      {loading ? (
        <Skeleton.Input
          active
          block
          size="small"
          className="w-3/5! leading-none! [&_.ant-skeleton-input]:h-16px! [&_.ant-skeleton-input]:min-w-0! [&_.ant-skeleton-input]:rounded-control! [&_.ant-skeleton-input]:align-middle!"
        />
      ) : (
        children
      )}
    </div>
  );
}

/** 复用系统列表的重要性等级配色，空值由调用方兜底。 */
function RiskBadge({ level }: { level: string }) {
  const grade = level.trim().toUpperCase();
  const color = riskLevelAppearance[grade.charAt(0)]?.color;
  return (
    <Tag
      variant="filled"
      color={color}
      className="m-0! inline-flex! h-20px! shrink-0! items-center rounded-full! px-2! text-12px! leading-none! font-600!"
    >
      {grade} 级
    </Tag>
  );
}

/** 将“编号/名称”拆成名称在前、编号随后，保持列表与详情一致的可读性。 */
function OrganizationValue({ value, matched }: { value?: string | null; matched: boolean }) {
  const trimmed = value?.trim();
  if (!trimmed) return <span className="text-text-muted">{matched ? '—' : '自动带出'}</span>;
  const separator = trimmed.indexOf('/');
  if (separator <= 0) {
    return (
      <span className="truncate text-text" title={trimmed}>
        {trimmed}
      </span>
    );
  }
  const orgCode = trimmed.slice(0, separator).trim();
  const orgName = trimmed.slice(separator + 1).trim();
  return (
    <span
      className="inline-flex min-w-0 items-baseline gap-x-1.5"
      title={`${orgName} (${orgCode})`}
    >
      <span className="truncate text-text">{orgName}</span>
      <span className="shrink-0 text-12px leading-none text-text-muted tabular-nums">
        {orgCode}
      </span>
    </span>
  );
}

type PersonItem = ReturnType<typeof peopleList>[number];

function uniquePeople(value: string | undefined): PersonItem[] {
  return [...new Map(peopleList(value).map((person) => [person.key, person])).values()];
}

/** 复用 Form.Item 统一标题与间距，以紧凑胶囊标签展示人员姓名与工号；人数较多时默认单行折叠。 */
function PeopleFormItem({
  className = '',
  label,
  tooltip,
  people,
  emptyText,
  collapsible = false,
}: {
  className?: string;
  label: string;
  tooltip?: string;
  people: PersonItem[];
  emptyText: string;
  collapsible?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const canCollapse = collapsible && people.length > ownerPreviewLimit;
  const visible = canCollapse && !expanded ? people.slice(0, ownerPreviewLimit) : people;

  return (
    <Form.Item
      className={`${className} min-[520px]:col-span-2 [&_.ant-form-item-control-input]:min-h-26px!`}
      tooltip={tooltip}
      label={
        <span className="inline-flex items-center gap-1.5">
          <span>{label}</span>
          {people.length > 1 && (
            <span className="inline-flex h-18px items-center rounded-full bg-watermark px-2 text-11px font-600 leading-none text-text-secondary tabular-nums [html[data-theme=dark]_&]:bg-white/10">
              {people.length}
            </span>
          )}
        </span>
      }
    >
      {people.length === 0 ? (
        <span className="inline-flex h-26px items-center text-13px leading-20px text-text-muted">
          {emptyText}
        </span>
      ) : (
        <ul
          id={listId}
          className={`m-0 flex list-none flex-wrap items-center gap-1.5 p-0 ${
            expanded
              ? 'max-h-108px overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]'
              : ''
          }`}
        >
          {visible.map((person) => (
            <li key={person.key} className="min-w-0 max-w-full">
              <Tag
                variant="filled"
                title={person.id ? `${person.name} (${person.id})` : person.name}
                className="m-0! inline-flex! h-26px! max-w-full! items-center gap-1.5 rounded-full! bg-[#f0f5fa]! px-2.5! py-0! text-13px! leading-none! [html[data-theme=dark]_&]:bg-[#3e4356]!"
              >
                <span className="truncate font-500 leading-20px text-text">{person.name}</span>
                {person.id && (
                  <span className="shrink-0 text-12px leading-20px text-text-secondary tabular-nums">
                    {person.id}
                  </span>
                )}
              </Tag>
            </li>
          ))}
          {canCollapse && (
            <li className="shrink-0">
              <Button
                type="text"
                size="small"
                aria-expanded={expanded}
                aria-controls={listId}
                className="h-26px! gap-0.5! rounded-full! border-0! bg-hover! pl-2.5! pr-2! text-12px! font-500! text-[#0958d9]! tabular-nums transition-colors duration-150 motion-reduce:transition-none hover:bg-accent-bg-hover! [html[data-theme=dark]_&]:text-accent-hover!"
                icon={
                  <span
                    className={`${expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'} size-12px`}
                    aria-hidden="true"
                  />
                }
                iconPlacement="end"
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? '收起' : `+${people.length - ownerPreviewLimit} 人`}
              </Button>
            </li>
          )}
        </ul>
      )}
    </Form.Item>
  );
}
