/** 新增与编辑共享纵向表单；目录结果随当前输入派生，避免切换类型或快速输入时使用旧响应。 */
import { useEffect, useId, useState } from 'react';
import { Alert, Button, Checkbox, Form, Input, Modal, Skeleton } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createSystem, updateSystem } from '@/api/systems';
import { useAppSelector } from '@/store/hooks';
import type { SystemInfo } from '@/types/systems';
import PeopleFormItem from './PeopleFormItem';
import { useSystemDirectoryLookup } from './useSystemDirectoryLookup';

interface FormValues {
  isFtc: boolean;
  systemName: string;
  systemArchNo: string;
}

// 新增名称随系统类型限制长度；编辑名称不可改，仅校验历史数据格式（允许小数点）。
const editNamePattern = /^[a-z0-9_.-]+$/i;

export default function SystemManagementModal({
  open,
  system,
  onClose,
  afterClose,
  onSaved,
}: {
  open: boolean;
  system?: SystemInfo;
  onClose: () => void;
  afterClose?: () => void;
  onSaved: () => void;
}) {
  const [form] = Form.useForm<FormValues>();
  const [descriptionDraft, setDescriptionDraft] = useState<string>();
  const isFtc = Form.useWatch('isFtc', form) ?? true;
  const autoMatchCode = !system && isFtc;
  const systemName = Form.useWatch('systemName', form) ?? system?.systemName ?? '';
  const typedCode = (Form.useWatch('systemArchNo', form) ?? system?.systemArchNo ?? '').trim();
  const userName = useAppSelector((state) => state.user.userInfo?.userName);
  const employeeId = useAppSelector((state) => state.user.userInfo?.employeeId);

  const lookup = useSystemDirectoryLookup({ system, autoMatchCode, systemName, typedCode });
  const { code, status } = lookup;
  // 将 FTC 查询结果回填到 Ant Design 表单。产品变化时 code 会先清空，
  // 手填模式则完全由输入控件管理字段值。
  useEffect(() => {
    if (autoMatchCode && form.getFieldValue('systemArchNo') !== code) {
      form.setFieldValue('systemArchNo', code);
    }
  }, [autoMatchCode, code, form]);
  const waiting = status === 'loading';
  const missingProduct = status === 'product-missing';
  const missingCode = status === 'subsystem-missing';
  const shownRecord = status === 'matched' ? lookup.record : undefined;
  // undefined 表示沿用当前目录描述，空字符串表示用户主动清空。
  const systemDesc = descriptionDraft ?? shownRecord?.systemDesc ?? '';
  const canSubmit = status === 'matched';

  const owners = system ? system.systemCharges : [userName, employeeId].filter(Boolean).join('/');

  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const input = { systemArchNo: values.systemArchNo.trim(), systemDesc };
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
  ) : canSubmit ? (
    <span className="i-lucide-circle-check size-14px text-success" aria-hidden="true" />
  ) : (
    <span className="hidden" aria-hidden="true" />
  );

  const ftcCodeExtra =
    missingProduct || missingCode
      ? undefined
      : waiting
        ? '正在匹配编码并查询系统信息…'
        : canSubmit
          ? '已自动匹配编码并带出系统信息'
          : '按产品代码自动匹配并带出系统信息';

  const archCodeExtra = missingCode
    ? undefined
    : waiting
      ? '正在查询系统信息…'
      : status === 'matched' && lookup.source === 'directory'
        ? '已查询并自动带出系统信息'
        : '填写后自动查询并带出系统信息';

  return (
    <Modal
      open={open}
      centered
      width="min(720px, calc(100vw - 32px))"
      title={<span className="text-18px font-600">{system ? '系统管理' : '新增系统'}</span>}
      okText={system ? '保存' : '提交新系统创建申请'}
      cancelText="取消"
      onCancel={() => {
        if (!mutation.isPending) onClose();
      }}
      afterClose={afterClose}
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
      {status === 'error' && (
        <Alert
          className="mb-4!"
          type="error"
          showIcon
          title={lookup.error.message}
          action={
            <Button size="small" onClick={lookup.retry}>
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
          // 目录来源变化时清空草稿，让新资料成为描述默认值。
          if (
            changed.isFtc !== undefined ||
            (changed.systemArchNo !== undefined && changed.systemArchNo.trim() !== typedCode) ||
            (autoMatchCode &&
              changed.systemName !== undefined &&
              changed.systemName.toUpperCase() !== systemName.toUpperCase())
          ) {
            setDescriptionDraft(undefined);
          }
          if (mutation.isError) mutation.reset();
        }}
        onFinish={(values) => {
          if (canSubmit && values.systemArchNo.trim() === code && !mutation.isPending) {
            mutation.mutate(values);
          }
        }}
      >
        <div className="sr-only" role="status">
          {waiting ? '正在查询系统信息' : ''}
        </div>

        <div className="grid grid-cols-1 gap-x-4 min-[520px]:grid-cols-2">
          {!system && (
            <Form.Item
              className="mb-3! min-[520px]:col-span-2 [&_.ant-form-item-control-input]:min-h-26px!"
              name="isFtc"
              label="系统类型"
              valuePropName="checked"
            >
              <Checkbox>
                <span className="text-text">FTC 金融交易云产品</span>
                <span className="ml-2 text-12px text-text-secondary">
                  勾选后按 3 位产品代码自动匹配编码
                </span>
              </Checkbox>
            </Form.Item>
          )}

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

          <Form.Item
            className="mb-3.5!"
            name="systemArchNo"
            label="架构办子系统编码"
            validateFirst
            extra={autoMatchCode ? ftcCodeExtra : archCodeExtra}
            help={
              missingProduct
                ? '未找到该 FTC 产品，请检查产品代码'
                : missingCode
                  ? '未找到该子系统编码，请检查后重试'
                  : undefined
            }
            validateStatus={missingProduct || missingCode ? 'error' : undefined}
            rules={[
              { required: true, whitespace: true, message: '请输入架构办子系统编码' },
              { max: 100, message: '最多 100 位' },
              { pattern: /^[a-z0-9_.]+$/i, message: '仅支持英文、数字、下划线和小数点' },
            ]}
          >
            <Input
              disabled={autoMatchCode || mutation.isPending}
              allowClear={!autoMatchCode}
              maxLength={100}
              placeholder={autoMatchCode ? '输入有效系统名称后自动填入' : '如 LL57.CAC'}
              suffix={codeStatusSuffix}
              classNames={autoMatchCode && code ? { input: 'text-text-secondary!' } : undefined}
            />
          </Form.Item>

          <ReadonlyField
            label="系统中文名"
            loading={waiting}
            value={shownRecord?.systemChineseName || (canSubmit ? '—' : '自动带出')}
          />

          <ReadonlyField
            label="系统重要性等级"
            loading={waiting}
            value={
              shownRecord?.sysRiskLevel?.trim()
                ? `${shownRecord.sysRiskLevel.trim().toUpperCase()} 级`
                : canSubmit
                  ? '未分级'
                  : '自动带出'
            }
          />

          <ReadonlyField
            label="科室"
            loading={waiting}
            value={organizationFieldValue(shownRecord?.ownRoom, canSubmit)}
          />

          <ReadonlyField
            label="室组"
            loading={waiting}
            value={organizationFieldValue(shownRecord?.ownGroup, canSubmit)}
          />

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
            className={system ? 'mb-3.5! min-[520px]:col-span-2' : 'mb-0! min-[520px]:col-span-2'}
            label="系统负责人"
            value={owners}
            emptyText="—"
            collapsible
          />
          {system && (
            <PeopleFormItem
              className="mb-0! min-[520px]:col-span-2"
              label="指定审批人"
              tooltip="低风险提权场景可指定审批人，未指定时默认由组长审批。如需修改，请联系平台人员。"
              value={system.approverCharge}
              emptyText="默认由组长审批"
            />
          )}
        </div>
      </Form>
    </Modal>
  );
}

/** 目录元数据沿用禁用输入框样式，由服务端查询结果填充。 */
function ReadonlyField({
  label,
  loading,
  value,
}: {
  label: string;
  loading: boolean;
  value: string;
}) {
  const id = useId();
  return (
    <Form.Item className="mb-3.5! min-w-0" label={label} htmlFor={loading ? undefined : id}>
      {loading ? (
        <Skeleton.Input active block className="[&_.ant-skeleton-input]:rounded-control!" />
      ) : (
        <Input id={id} disabled value={value} title={value} />
      )}
    </Form.Item>
  );
}

/** 将目录的“编号/名称”格式转换为名称在前的显示值。 */
function organizationFieldValue(value: string | null | undefined, matched: boolean) {
  const trimmed = value?.trim();
  if (!trimmed) return matched ? '—' : '自动带出';
  const separator = trimmed.indexOf('/');
  if (separator <= 0) return trimmed;
  const orgCode = trimmed.slice(0, separator).trim();
  const orgName = trimmed.slice(separator + 1).trim();
  return orgName ? `${orgName} ${orgCode}` : orgCode;
}
