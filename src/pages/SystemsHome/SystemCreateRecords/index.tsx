/**
 * 系统新增记录弹窗：按当前登录用户一事通号服务端分页展示 CTSYS 流程单据。
 * 系统信息存于后端序列化的 processParam JSON 中，解析容错避免脏数据阻断整表渲染。
 */
import { useMemo, useState } from 'react';
import {
  Alert,
  Avatar,
  Button,
  Modal,
  Skeleton,
  Table,
  Tag,
  Tooltip,
  type TableColumnsType,
} from 'antd';
import { useQuery } from '@tanstack/react-query';
import { systemCreateRecordsOptions } from '@/queries/systems';
import { useAppSelector } from '@/store/hooks';
import type {
  SystemCreateProcessParam,
  SystemCreateProcessStatus,
  SystemCreateRecord,
} from '@/types/systems';
import { peopleList } from '@/utils/systemPeople';

const defaultPageSize = 10;
const pageSizeOptions = [10, 20, 50];
const recordsScroll = { x: 900, y: 'min(480px, max(120px, calc(100dvh - 240px)))' };
const skeletonRows = Array.from({ length: defaultPageSize }, (_, id) => ({ id }));

const personAvatarTones = [
  'bg-[#e6f4ff]! text-[#0958d9]! [html[data-theme=dark]_&]:bg-[#1d3a5f]! [html[data-theme=dark]_&]:text-[#69b1ff]!',
  'bg-[#e6fffb]! text-[#08979c]! [html[data-theme=dark]_&]:bg-[#163c3e]! [html[data-theme=dark]_&]:text-[#5cdbd3]!',
  'bg-[#f0f5ff]! text-[#1d39c4]! [html[data-theme=dark]_&]:bg-[#222c56]! [html[data-theme=dark]_&]:text-[#85a5ff]!',
  'bg-[#f9f0ff]! text-[#531dab]! [html[data-theme=dark]_&]:bg-[#30224c]! [html[data-theme=dark]_&]:text-[#b37feb]!',
  'bg-[#f6ffed]! text-[#389e0d]! [html[data-theme=dark]_&]:bg-[#1d3b24]! [html[data-theme=dark]_&]:text-[#73d13d]!',
  'bg-[#fff7e6]! text-[#d46b08]! [html[data-theme=dark]_&]:bg-[#422f1d]! [html[data-theme=dark]_&]:text-[#ffc069]!',
] as const;

function personAvatarTone(key: string) {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return personAvatarTones[hash % personAvatarTones.length];
}

/** 孺牛平台单据详情跳转地址（当前使用占位前缀，待正式地址确认后统一替换）。 */
function buildRuniuDetailUrl(runiuId: string) {
  return `https://runiu.cmbchina.com/detail?id=${encodeURIComponent(runiuId)}`;
}

/** 安全反序列化 processParam，异常或非对象载荷均降级为空对象。 */
function parseSystemCreateProcessParam(raw: string): SystemCreateProcessParam {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as SystemCreateProcessParam)
      : {};
  } catch {
    return {};
  }
}

const statusAppearance: Record<
  SystemCreateProcessStatus,
  { label: string; color: 'processing' | 'success' | 'error'; icon: string }
> = {
  P: { label: '流程中', color: 'processing', icon: 'i-lucide-clock-3' },
  S: { label: '成功', color: 'success', icon: 'i-lucide-circle-check' },
  F: { label: '失败', color: 'error', icon: 'i-lucide-circle-x' },
};

interface CreateRecordRow {
  record: SystemCreateRecord;
  systemName: string;
  systemChineseName: string;
  systemArchNo: string;
}

const columns = [
  {
    title: '孺牛单号',
    key: 'runiuId',
    width: 148,
    render: (_, { record }) => {
      const runiuId = record.runiuId?.trim();
      if (!runiuId) return <span className="text-text-muted">—</span>;
      return (
        <Tooltip title="跳转孺牛平台查看单据">
          <a
            href={buildRuniuDetailUrl(runiuId)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`打开孺牛单号 ${runiuId}（新窗口）`}
            className="group -ml-2 inline-flex items-center gap-1 rounded-control px-2 py-1 font-mono text-13px font-500 text-accent-text! no-underline! transition-[background-color,transform] duration-150 hover:bg-hover active:scale-[0.96] motion-reduce:transition-none tabular-nums layout-focus"
          >
            <span>{runiuId}</span>
            <span
              className="i-lucide-arrow-up-right size-13.5px shrink-0 opacity-70 transition-[transform,opacity] duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </a>
        </Tooltip>
      );
    },
  },
  {
    title: '系统名称',
    dataIndex: 'systemName',
    key: 'systemName',
    width: 144,
    render: (value: string) =>
      value ? (
        <span className="block truncate text-14px font-600 text-text" title={value}>
          {value}
        </span>
      ) : (
        <span className="text-text-muted">—</span>
      ),
  },
  {
    title: '系统中文名',
    dataIndex: 'systemChineseName',
    key: 'systemChineseName',
    render: (value: string) =>
      value ? (
        <span className="block truncate text-13px text-text-secondary" title={value}>
          {value}
        </span>
      ) : (
        <span className="text-text-muted">—</span>
      ),
  },
  {
    title: '架构办子系统编码',
    dataIndex: 'systemArchNo',
    key: 'systemArchNo',
    width: 156,
    render: (value: string) =>
      value ? (
        <Tag
          variant="outlined"
          title={value}
          className="m-0! inline-flex! max-w-full! items-center rounded-control! border-border-subtle! bg-sidebar! px-2! py-0.5! font-mono text-12px! font-500! leading-18px! text-text-secondary!"
        >
          <span className="truncate">{value}</span>
        </Tag>
      ) : (
        <span className="text-text-muted">—</span>
      ),
  },
  {
    title: '审批人',
    key: 'approveName',
    width: 168,
    render: (_, { record }) => <ApproverCell value={record.approveName} />,
  },
  {
    title: '申请状态',
    key: 'processStatus',
    width: 108,
    render: (_, { record }) => <ProcessStatusTag status={record.processStatus} />,
  },
] satisfies TableColumnsType<CreateRecordRow>;

export default function SystemCreateRecordsModal({ onClose }: { onClose: () => void }) {
  const ystId = useAppSelector((state) => state.user.userInfo?.ystId?.trim() || null);
  const [pagination, setPagination] = useState({
    ystId,
    pageNum: 1,
    pageSize: defaultPageSize,
  });
  if (pagination.ystId !== ystId) {
    setPagination({ ystId, pageNum: 1, pageSize: pagination.pageSize });
  }
  const pageNum = pagination.ystId === ystId ? pagination.pageNum : 1;
  const pageSize = pagination.pageSize;

  const [knownTotal, setKnownTotal] = useState({ ystId, total: 0 });
  if (knownTotal.ystId !== ystId) {
    setKnownTotal({ ystId, total: 0 });
  }

  const query = useQuery({
    ...systemCreateRecordsOptions({
      ystId: ystId ?? '',
      pageNum,
      pageSize,
    }),
    enabled: Boolean(ystId),
    refetchOnMount: 'always',
  });

  if (query.data && query.data.total !== knownTotal.total && knownTotal.ystId === ystId) {
    setKnownTotal({ ystId, total: query.data.total });
  }

  const rows = useMemo<CreateRecordRow[]>(
    () =>
      (query.data?.records ?? []).map((record) => {
        const param = parseSystemCreateProcessParam(record.processParam);
        return {
          record,
          systemName: param.systemName?.trim() ?? '',
          systemChineseName: param.systemChineseName?.trim() ?? '',
          systemArchNo: param.systemArchNo?.trim() ?? '',
        };
      }),
    [query.data?.records],
  );

  const total = query.data?.total ?? (knownTotal.ystId === ystId ? knownTotal.total : 0);
  const activePage = query.data?.pageNum ?? pageNum;

  return (
    <Modal
      open
      centered
      width="min(960px, calc(100vw - 32px))"
      title={<span className="text-18px font-600 leading-26px text-text">新增记录</span>}
      footer={null}
      onCancel={onClose}
      classNames={{ body: 'pt-2.5!' }}
    >
      {!ystId ? (
        <Alert type="warning" showIcon title="当前登录资料缺少一事通号，无法查询新增记录" />
      ) : (
        <>
          {query.error && (
            <Alert
              className="mb-3!"
              type="error"
              showIcon
              title={query.error.message}
              action={
                <Button size="small" onClick={() => void query.refetch()}>
                  重试
                </Button>
              }
            />
          )}

          {query.isPending && total === 0 ? (
            <RecordsSkeleton />
          ) : (
            <Table<CreateRecordRow>
              size="middle"
              rowKey={(row) => row.record.id}
              columns={columns}
              dataSource={query.isPending ? undefined : rows}
              loading={query.isFetching}
              locale={{
                emptyText: query.error ? '记录加载失败，请点击上方重试' : '暂无系统新增记录',
              }}
              pagination={
                total > 0 && {
                  current: activePage,
                  pageSize,
                  total,
                  pageSizeOptions,
                  showSizeChanger: true,
                  showTotal: (count) => `共 ${count} 条记录`,
                  showLessItems: true,
                  onChange: (nextPage, nextSize) => {
                    setPagination({
                      ystId,
                      pageNum: nextSize === pageSize ? nextPage : 1,
                      pageSize: nextSize,
                    });
                  },
                }
              }
              scroll={recordsScroll}
            />
          )}
        </>
      )}
    </Modal>
  );
}

// 复用实际列宽和表头，让加载完成时表格对齐。
const skeletonColumns: TableColumnsType<(typeof skeletonRows)[number]> = columns.map(
  ({ key, title, width }, index) => ({
    key,
    title,
    width,
    render: () => (
      <span className="flex h-32px items-center">
        <Skeleton.Input
          active
          size="small"
          className={`max-w-full! [&_.ant-skeleton-input]:h-14px! [&_.ant-skeleton-input]:w-full! [&_.ant-skeleton-input]:min-w-0! ${index === columns.length - 1 ? 'w-56px!' : 'w-84px!'}`}
        />
      </span>
    ),
  }),
);

function RecordsSkeleton() {
  return (
    <div aria-busy="true" aria-label="正在加载新增记录">
      <Table
        size="middle"
        rowKey="id"
        columns={skeletonColumns}
        dataSource={skeletonRows}
        pagination={false}
        scroll={recordsScroll}
      />
    </div>
  );
}

function ApproverCell({ value }: { value: string | null }) {
  const people = peopleList(value ?? undefined);
  if (!people.length) return <span className="text-text-muted">—</span>;
  const [primary, ...rest] = people;
  const toneKey = primary.id || primary.name;
  const fullLabel = people
    .map((person) => (person.id ? `${person.name}（${person.id}）` : person.name))
    .join('、');

  return (
    <span className="flex min-w-0 items-center gap-2" title={fullLabel}>
      <Avatar
        size={24}
        className={`${personAvatarTone(toneKey)} shrink-0 text-11px! font-600!`}
        aria-hidden="true"
      >
        {primary.initial}
      </Avatar>
      <span className="flex min-w-0 flex-col leading-4">
        <span className="truncate text-13px font-500 text-text">{primary.name}</span>
        {primary.id && (
          <span className="truncate text-11px text-text-muted tabular-nums">{primary.id}</span>
        )}
      </span>
      {rest.length > 0 && (
        <Tooltip title={fullLabel}>
          <span className="shrink-0 rounded-full bg-hover px-1.5 py-0.5 text-11px font-500 leading-14px text-accent-text tabular-nums">
            +{rest.length}
          </span>
        </Tooltip>
      )}
    </span>
  );
}

function ProcessStatusTag({ status }: { status: SystemCreateProcessStatus }) {
  const meta = Object.hasOwn(statusAppearance, status) ? statusAppearance[status] : undefined;
  if (!meta) {
    return (
      <Tag variant="filled" className="m-0! rounded-full! px-2.5!">
        {status || '未知'}
      </Tag>
    );
  }
  return (
    <Tag
      variant="filled"
      color={meta.color}
      className="m-0! inline-flex! h-24px! items-center gap-1 rounded-full! px-2.5! text-12px! font-500! leading-none!"
    >
      <span className={`${meta.icon} size-12.5px shrink-0`} aria-hidden="true" />
      <span>{meta.label}</span>
    </Tag>
  );
}
