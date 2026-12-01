/** 系统新增记录的分页契约，并将流程参数转换为表格需要的字段。 */
import { requestData } from '@/http/request.ts';

export interface SystemCreationRecordParams {
  ystId: string;
  pageNum: number;
  pageSize: number;
}

interface ProcessParams {
  systemName?: string;
  systemChineseName?: string;
  systemArchNo?: string;
}

interface RawRecord {
  id: number;
  runiuId: string | null;
  approveName: string | null;
  processStatus: string;
  processParam: string | null;
}

export interface SystemCreationRecord extends Omit<RawRecord, 'processParam'>, ProcessParams {}

interface RecordPage<T> {
  records: T[];
  total: number;
  pageNum: number;
  pageSize: number;
}

/** 单条历史流程的参数无法解析时，仍保留单号、审批人和状态。 */
function readProcessParams(value: string | null): ProcessParams {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return {};
    const params = parsed as Record<string, unknown>;
    return {
      systemName: typeof params.systemName === 'string' ? params.systemName : undefined,
      systemChineseName:
        typeof params.systemChineseName === 'string' ? params.systemChineseName : undefined,
      systemArchNo: typeof params.systemArchNo === 'string' ? params.systemArchNo : undefined,
    };
  } catch {
    return {};
  }
}

export async function loadSystemCreationRecords(
  params: SystemCreationRecordParams,
  signal?: AbortSignal,
): Promise<RecordPage<SystemCreationRecord>> {
  const page = await requestData<RecordPage<RawRecord>>({
    url: '/api/systems/creation-records',
    params,
    signal,
  });
  return {
    ...page,
    records: page.records.map(({ processParam, ...record }) => ({
      ...record,
      ...readProcessParams(processParam),
    })),
  };
}
