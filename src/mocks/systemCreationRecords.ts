/** 模拟按申请人分页的新增记录，覆盖三种流程状态及第二页。 */
const statuses = ['P', 'S', 'F'];
const records = Array.from({ length: 12 }, (_, index) => ({
  id: 12408 - index,
  applicant: '演示用户/310798',
  processType: 'CTSYS',
  processStatus: statuses[index % statuses.length],
  processParam: JSON.stringify({
    systemName: `demo-system-${index + 1}`,
    systemChineseName: `演示系统 ${index + 1}`,
    systemArchNo: `DEMO.${index + 1}`,
  }),
  approveName: '演示审批人/100001',
  runiuId: String(1195553200 - index),
}));

export function systemCreationRecords(ystId: string, pageNum: number, pageSize: number) {
  const matching = records.filter((record) => record.applicant.endsWith(`/${ystId}`));
  const current = Math.min(pageNum, Math.max(1, Math.ceil(matching.length / pageSize)));
  const start = (current - 1) * pageSize;
  return {
    records: matching.slice(start, start + pageSize),
    total: matching.length,
    pageNum: current,
    pageSize,
  };
}
