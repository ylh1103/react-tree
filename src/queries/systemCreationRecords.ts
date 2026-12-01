import { queryOptions } from '@tanstack/react-query';
import {
  loadSystemCreationRecords,
  type SystemCreationRecordParams,
} from '@/api/systemCreationRecords.ts';

/** 申请人的记录按一事通 ID 和页码隔离，离开页面时取消在途请求。 */
export const systemCreationRecordsOptions = (params: SystemCreationRecordParams) =>
  queryOptions({
    queryKey: ['systems', 'creation-records', params],
    queryFn: ({ signal }) => loadSystemCreationRecords(params, signal),
  });
