/** 展示当前用户的系统新增流程记录，打开弹窗时从第一页查询。 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Empty, Modal, Spin, Table, Tag, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import type { SystemCreationRecord } from '@/api/systemCreationRecords';
import { systemCreationRecordsOptions } from '@/queries/systemCreationRecords';

const pageSize = 10;
const placeholderRuniuDetailUrl = 'https://runiu.example.invalid/process/{runiuId}';
const statusDisplay = {
  P: { label: '流程中', color: 'processing' },
  S: { label: '成功', color: 'success' },
  F: { label: '失败', color: 'error' },
} as const;

function runiuDetailHref(runiuId: string) {
  const template: string =
    import.meta.env.VITE_RUNIU_DETAIL_URL_TEMPLATE?.trim() || placeholderRuniuDetailUrl;
  if (!template?.includes('{runiuId}')) return;
  try {
    const url = new URL(template.replaceAll('{runiuId}', encodeURIComponent(runiuId)));
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    // 详情地址配置无效时仍展示流程单号。
  }
}

const columns: TableColumnsType<SystemCreationRecord> = [
  {
    title: '孺牛单号',
    dataIndex: 'runiuId',
    width: 132,
    className: 'tabular-nums',
    render: (_value, { runiuId }) => {
      if (!runiuId) return '—';
      const href = runiuDetailHref(runiuId);
      return href ? (
        <Typography.Link
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1"
          aria-label={`打开孺牛单号 ${runiuId}（新标签页）`}
        >
          {runiuId}
          <span className="i-lucide-external-link h-3 w-3 shrink-0" aria-hidden="true" />
        </Typography.Link>
      ) : (
        <span title="孺牛详情地址配置无效">{runiuId}</span>
      );
    },
  },
  {
    title: '系统名称',
    dataIndex: 'systemName',
    width: 172,
    className: 'break-all',
    render: (value) => value || '—',
  },
  {
    title: '系统中文名',
    dataIndex: 'systemChineseName',
    className: 'break-words',
    render: (value) => value || '—',
  },
  {
    title: '架构办子系统编码',
    dataIndex: 'systemArchNo',
    width: 155,
    render: (value) => value || '—',
  },
  { title: '审批人', dataIndex: 'approveName', width: 140, render: (value) => value || '—' },
  {
    title: '申请状态',
    dataIndex: 'processStatus',
    width: 100,
    render: (_value, { processStatus }) => {
      const status = statusDisplay[processStatus as keyof typeof statusDisplay];
      return Object.hasOwn(statusDisplay, processStatus) ? (
        <Tag className="me-0!" color={status.color}>
          {status.label}
        </Tag>
      ) : (
        '—'
      );
    },
  },
];

function RecordsTable({ ystId }: { ystId: string }) {
  const [pagination, setPagination] = useState({ pageNum: 1, total: 0 });
  const query = useQuery(
    systemCreationRecordsOptions({ ystId, pageSize, pageNum: pagination.pageNum }),
  );
  const current = query.data?.pageNum ?? pagination.pageNum;
  const loadingWithoutRows = query.isFetching && query.data === undefined;
  // 翻页期间保留已知总数，表格仅展示当前查询键的记录。
  const total = query.data?.total ?? pagination.total;

  return (
    <>
      {query.isError && (
        <Alert
          className="mb-3"
          title={query.error.message}
          type="error"
          showIcon
          action={
            <Button size="small" onClick={() => void query.refetch()}>
              重试
            </Button>
          }
        />
      )}
      <Table
        size="medium"
        rowKey="id"
        columns={columns}
        dataSource={query.data?.records}
        loading={query.isFetching && !loadingWithoutRows}
        locale={{
          // 无数据时在表体展示加载状态，避免 Table 的遮罩覆盖表头。
          emptyText: loadingWithoutRows ? (
            <div className="min-h-48 flex flex-col items-center justify-center gap-3" role="status">
              <Spin size="large" aria-hidden="true" />
              <Typography.Text type="secondary">正在加载新增记录…</Typography.Text>
            </div>
          ) : query.isSuccess ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无新增记录" />
          ) : null,
        }}
        pagination={{
          size: 'medium',
          current,
          total,
          pageSize,
          showSizeChanger: false,
          showTotal: (count) => <span className="text-text-secondary">共 {count} 条</span>,
          onChange: (pageNum) => setPagination({ pageNum, total }),
        }}
        scroll={{ x: 840 }}
      />
    </>
  );
}

export default function SystemCreationRecordsModal({
  open,
  onClose,
  ystId,
}: {
  open: boolean;
  onClose: () => void;
  ystId: string | null;
}) {
  return (
    <Modal
      title="系统新增记录"
      open={open}
      onCancel={onClose}
      destroyOnHidden
      footer={null}
      width={960}
      classNames={{ body: 'pt-3' }}
    >
      {ystId && <RecordsTable key={ystId} ystId={ystId} />}
    </Modal>
  );
}
