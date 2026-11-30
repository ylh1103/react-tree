/** 模拟系统目录与关系响应；目录关系用于前端演示授权；业务模拟接口仍保留错误注入，真实后端须独立鉴权。 */
import type {
  AllSystemInfo,
  CreateSystemInput,
  MySystemInfo,
  OperUserRefSystem,
  PersonCandidate,
  SystemCreateProcessStatus,
  SystemCreateRecord,
  SystemCreateRecordPage,
  SystemCreateRecordPageParams,
  SystemInfo,
  SystemMember,
  SystemPage,
  SystemPageParams,
  SubsystemMetadata,
  UpdateSystemInput,
} from '@/types/systems.ts';
import { mockSystems, mockSystemRelations } from './systems.ts';
import { createMockParameters } from './parameters.ts';
import { mockConfig } from './config.ts';
import type { LoginUser } from '@/types/user.ts';
import { peopleList } from '../utils/systemPeople.ts';
import { readMock, writeMock } from './storage.ts';

type Fail = (status: number, message: string) => never;
/** 只返回业务字段，避免旧版模拟持久化中的访问者资料重新进入接口响应。 */
const records = () =>
  readMock<SystemInfo[]>(
    'systems',
    mockSystems.map((item) => ({
      ...item,
      // 需求示例保留小规模清单；其余既有夹具继续使用全局压力测试规模。
      appCount:
        item.systemName === 'CACTEST1'
          ? item.appCount
          : item.appCount
            ? mockConfig.applicationCount
            : 0,
      paramTypeCount: item.paramTypeCount
        ? Math.min(item.paramTypeCount, createMockParameters().length)
        : 0,
    })),
  ).map((item) => ({
    systemName: item.systemName,
    ...(item.isFtc !== undefined ? { isFtc: item.isFtc } : {}),
    systemChineseName: item.systemChineseName,
    systemArchNo: item.systemArchNo,
    systemDesc: item.systemDesc,
    appCount: item.appCount,
    paramTypeCount: item.paramTypeCount,
    systemCharges: item.systemCharges,
    ownRoom: item.ownRoom,
    ownGroup: item.ownGroup,
    sysRiskLevel: item.sysRiskLevel,
    approverYstId: item.approverYstId,
    approverCharge: item.approverCharge,
  }));
const relations = () => readMock('system-relations', mockSystemRelations);
/** 全部目录只附加明确的加入标记，不泄露个人编号和角色。 */
export function allSystems(): AllSystemInfo[] {
  const membership = relations();
  return records().map((item) => ({
    ...item,
    userRelation: Object.prototype.hasOwnProperty.call(membership, item.systemName),
  }));
}

/** 模拟后端先查询再分页；返回真实 total 和当前有效页，空结果固定为第一页。 */
export function systemPage(params: SystemPageParams): SystemPage {
  const keyword = params.keyword.trim().toLocaleLowerCase();
  const filtered = allSystems().filter(
    (item) =>
      (params.userRelation === undefined || item.userRelation === params.userRelation) &&
      [
        item.systemName,
        item.systemChineseName,
        item.systemArchNo,
        item.ownRoom,
        item.ownGroup,
        item.systemCharges,
        item.approverCharge,
      ].some((value) => value.toLocaleLowerCase().includes(keyword)),
  );
  const pageNum = Math.min(
    params.pageNum,
    Math.max(1, Math.ceil(filtered.length / params.pageSize)),
  );
  return {
    records: filtered.slice((pageNum - 1) * params.pageSize, pageNum * params.pageSize),
    total: filtered.length,
    pageNum,
    pageSize: params.pageSize,
  };
}

/** 申请按发起账号保存；重复提交返回同一待审批状态，不写入成员关系。 */
export function requestSystemJoin(name: string, key: string, fail: Fail) {
  accessSystem(name, fail);
  if (Object.hasOwn(relations(), name)) return fail(409, '你已加入该系统');
  const pending = readMock<string[]>(key, []);
  if (!pending.includes(name)) writeMock(key, [...pending, name]);
  return { status: 'pending' } as const;
}
/** 我的目录单独返回接口角色；旧 systems 存储里的遗留身份字段仍被剔除。 */
export function mySystems(): MySystemInfo[] {
  const membership = relations();
  return records().flatMap((item) =>
    Object.prototype.hasOwnProperty.call(membership, item.systemName)
      ? [{ ...item, ...membership[item.systemName] }]
      : [],
  );
}
/** 按系统查找业务资料；403/503 直接模拟接口结果，真实后端必须独立校验登录与授权，不能依赖前端入口。 */
export function accessSystem(name: string, fail: Fail): SystemInfo {
  const system = records().find((item) => item.systemName === name);
  if (!system) return fail(404, '系统不存在');
  if (mockConfig.systemAccessError)
    return fail(mockConfig.systemAccessError, '系统服务拒绝本次请求');
  return system;
}
/** 独立架构目录示例包含尚未接入平台的子系统，创建系统不会改变目录结果。 */
const architectureDirectory = [
  ...mockSystems,
  {
    ...mockSystems[0],
    systemArchNo: 'LL57.PAY',
    systemChineseName: '金融交易云支付',
    systemDesc: '处理金融交易云的支付交易',
  },
  {
    ...mockSystems[0],
    systemArchNo: 'LL57.RSK',
    systemChineseName: '金融交易云风控',
    systemDesc: '处理金融交易云的风险识别与控制',
  },
  {
    ...mockSystems[0],
    systemArchNo: 'LL57.OPS',
    systemChineseName: '应用运维服务',
    systemDesc: '管理应用运行监控与运维任务',
  },
];
const emptyMetadata: SubsystemMetadata = {
  systemDesc: '',
  systemChineseName: '',
  sysRiskLevel: '',
  ownRoom: '',
  ownGroup: '',
};

export function ftcSubsystem(name: string) {
  const product = ['CAC', 'PAY', 'RSK'].find((item) => item === name.toUpperCase());
  return product ? { systemArchNo: `LL57.${product}` } : null;
}

export function subsystemMetadata(code: string): SubsystemMetadata | null {
  const entry = architectureDirectory.find((item) => item.systemArchNo === code);
  if (!entry) return null;
  const { systemChineseName, sysRiskLevel, ownRoom, ownGroup, systemDesc } = entry;
  return { systemChineseName, sysRiskLevel, ownRoom, ownGroup, systemDesc };
}

function requireMetadata(code: string, fail: Fail) {
  return code ? (subsystemMetadata(code) ?? fail(400, '未找到该子系统编码')) : emptyMetadata;
}

export function createSystem(
  input: CreateSystemInput,
  fail: Fail,
  user?: LoginUser | null,
): SystemInfo {
  const list = records();
  const name = typeof input?.systemName === 'string' ? input.systemName.trim() : '';
  const submittedCode = typeof input?.systemArchNo === 'string' ? input.systemArchNo.trim() : '';
  const legacy = input?.isFtc === undefined;
  const arch = input?.isFtc ? (ftcSubsystem(name)?.systemArchNo ?? '') : submittedCode;
  if (!name) return fail(400, '请填写系统英文名');
  if (legacy && (!arch || !input.systemChineseName?.trim()))
    return fail(400, '请填写系统英文名、中文名和架构编码');
  if (!legacy && !(input.isFtc ? /^[a-z0-9]{3}$/i : /^[a-z0-9_-]{1,10}$/i).test(name))
    return fail(400, '系统名称格式无效');
  if (input.isFtc && !arch) return fail(400, '未找到该 FTC 产品');
  if (list.some((item) => item.systemName === name || (arch && item.systemArchNo === arch)))
    return fail(409, '系统英文名或架构编码已存在');
  const metadata = legacy
    ? {
        systemChineseName: input.systemChineseName.trim(),
        systemDesc: '',
        ownRoom: input.ownRoom ?? '',
        ownGroup: input.ownGroup ?? '',
        sysRiskLevel: input.sysRiskLevel ?? '',
      }
    : requireMetadata(arch, fail);
  const approverCharge = legacy ? (input.approverCharge ?? '') : '';
  const owner = !legacy && user ? [user.userName, user.employeeId].filter(Boolean).join('/') : '';
  const system: SystemInfo = {
    ...metadata,
    ...(!legacy && { isFtc: input.isFtc }),
    systemName: name,
    systemArchNo: arch,
    systemDesc: input.systemDesc ?? metadata.systemDesc,
    approverCharge,
    approverYstId: approverCharge
      .split(',')
      .map((item) => item.split('/')[1])
      .filter(Boolean)
      .join(','),
    systemCharges: owner,
    appCount: 0,
    paramTypeCount: 0,
  };
  writeMock('systems', [system, ...list]);
  // 模拟创建接口将新系统关联到我的目录；没有真实身份时不填造员工编号。
  writeMock('system-relations', { ...relations(), [name]: { ystId: '', role: 'R' } });
  if (!legacy && user?.ystId) recordSystemCreation(system, user);
  return system;
}

/** 更新只接收描述和编码，FTC 编码及人员字段保留原值。 */
export function updateSystem(
  name: string,
  input: UpdateSystemInput,
  user: LoginUser | null,
  fail: Fail,
) {
  if (!user) return fail(401, '请先登录');
  const system = accessSystem(name, fail);
  // 模拟写入端也校验当前关系角色，避免只依赖菜单可见性。
  if (user.userType !== '0' && relations()[name]?.role !== 'R') return fail(403, '无系统管理权限');
  if (typeof input?.systemArchNo !== 'string' || typeof input?.systemDesc !== 'string')
    return fail(400, '系统管理参数无效');
  const list = records();
  const code = input.systemArchNo.trim();
  if (system.isFtc && code !== system.systemArchNo) return fail(400, 'FTC 子系统编码不可修改');
  if (code && list.some((item) => item.systemName !== name && item.systemArchNo === code))
    return fail(409, '架构编码已存在');
  const updated = {
    ...system,
    ...(code !== system.systemArchNo && requireMetadata(code, fail)),
    systemArchNo: code,
    systemDesc: input.systemDesc,
  };
  writeMock(
    'systems',
    list.map((item) => (item.systemName === name ? updated : item)),
  );
  return updated;
}

const membersKey = (name: string) => `system-members:${name}`;
const sampleMembers: SystemMember[] = [
  { ystId: '307281', userName: '余甜', systemName: 'CACTEST1', role: 'R', approverUserId: ' ' },
  {
    ystId: '310798',
    userName: '谢伟业',
    systemName: 'CACTEST1',
    role: 'R',
    approverUserId: '310798',
  },
  { ystId: '324985', userName: '刘涛', systemName: 'CACTEST1', role: 'R', approverUserId: ' ' },
];
/** 示例系统使用需求样例；其余系统由负责人字段派生，避免凭空造人。 */
export function systemMembers(name: string, fail: Fail): SystemMember[] {
  const system = accessSystem(name, fail);
  const stored = readMock<SystemMember[] | null>(membersKey(name), null);
  if (stored) return stored;
  if (name === 'CACTEST1') return sampleMembers;
  return peopleList(system.systemCharges)
    .filter((person) => person.id)
    .map((person) => ({
      ystId: person.id,
      userName: person.name,
      systemName: name,
      role: 'R' as const,
      approverUserId: ' ',
    }));
}

const personDirectory: PersonCandidate[] = [
  {
    ystId: 'AAFPDP',
    sapId: 'IT009682',
    userName: '晏露辉',
    orgName: '招商银行/总行/信息技术部/零售应用研发中心/信用卡开发团队/信用卡账务开发一室/账务一组',
    position: null,
    leaderInfo: null,
    cmbUserType: null,
  },
  {
    ystId: '307281',
    sapId: 'IT000001',
    userName: '余甜',
    orgName: '招商银行/总行/信息技术部/零售应用研发中心/信用卡开发团队/信用卡账务开发一室/账务二组',
    position: null,
    leaderInfo: null,
    cmbUserType: null,
  },
  {
    ystId: '324985',
    sapId: 'IT000002',
    userName: '刘涛',
    orgName: '招商银行/总行/信息技术部/零售应用研发中心/信用卡开发团队/信用卡账务开发二室/账务三组',
    position: null,
    leaderInfo: null,
    cmbUserType: null,
  },
  {
    ystId: '310798',
    sapId: 'IT000003',
    userName: '谢伟业',
    orgName: '招商银行/总行/信息技术部/零售应用研发中心/信用卡开发团队/信用卡账务开发二室/账务四组',
    position: null,
    leaderInfo: null,
    cmbUserType: null,
  },
];
export function searchPersons(keyword: string): PersonCandidate[] {
  const text = keyword.trim().toLocaleLowerCase();
  if (!text) return [];
  return personDirectory.filter((item) =>
    [item.userName, item.ystId, item.sapId, item.orgName].some((value) =>
      value.toLocaleLowerCase().includes(text),
    ),
  );
}

/** 同一写入接口：不存在则添加，已存在则只改角色。 */
export function saveSystemMembers(list: OperUserRefSystem[], user: LoginUser | null, fail: Fail) {
  if (!user) return fail(401, '请先登录');
  if (!Array.isArray(list) || !list.length) return fail(400, '成员参数无效');
  const name = list[0].systemName;
  if (list.some((item) => item.systemName !== name || !item.ystId || !item.userName))
    return fail(400, '成员参数无效');
  if (
    !['V', 'D', 'R'].includes(
      list.find((item) => !['V', 'D', 'R'].includes(item.role))?.role ?? 'V',
    )
  )
    return fail(400, '角色无效');
  const current = systemMembers(name, fail);
  if (user.userType !== '0' && relations()[name]?.role !== 'R') return fail(403, '无系统管理权限');
  const next = [...current];
  for (const item of list) {
    const index = next.findIndex((member) => member.ystId === item.ystId);
    if (index >= 0) next[index] = { ...next[index], role: item.role };
    else
      next.push({
        ystId: item.ystId,
        userName: item.userName,
        systemName: name,
        role: item.role,
        approverUserId: ' ',
      });
  }
  writeMock(membersKey(name), next);
  return {};
}

export function removeSystemMember(
  name: string,
  ystId: string,
  user: LoginUser | null,
  fail: Fail,
) {
  if (!user) return fail(401, '请先登录');
  const current = systemMembers(name, fail);
  if (user.userType !== '0' && relations()[name]?.role !== 'R') return fail(403, '无系统管理权限');
  writeMock(
    membersKey(name),
    current.filter((member) => member.ystId !== ystId),
  );
  return {};
}

const createRecordsKey = 'system-create-records';

interface SeedCreateRecord {
  id: number;
  applicant: string;
  processStatus: SystemCreateProcessStatus;
  isFtcApp: boolean;
  systemName: string;
  systemChineseName: string;
  systemArchNo: string;
  systemDesc: string;
  ownRoom: string;
  ownGroup: string;
  sysRiskLevel: string;
  department: string;
  approveName: string | null;
  runiuId: string | null;
  processResult: string | null;
  techCrtTime: string;
  techMntTime: string;
  techVersion: number;
  runiuSnId: string | null;
}

function buildCreateRecord(seed: SeedCreateRecord): SystemCreateRecord {
  return {
    id: seed.id,
    applicant: seed.applicant,
    processType: 'CTSYS',
    processStatus: seed.processStatus,
    processParam: JSON.stringify({
      isFtcApp: seed.isFtcApp,
      systemName: seed.systemName,
      systemChineseName: seed.systemChineseName,
      systemArchNo: seed.systemArchNo,
      systemDesc: seed.systemDesc,
      ownRoom: seed.ownRoom,
      ownGroup: seed.ownGroup,
      sysRiskLevel: seed.sysRiskLevel,
      department: seed.department,
    }),
    approveName: seed.approveName,
    runiuId: seed.runiuId,
    processResult: seed.processResult,
    paramChangePushId: null,
    paramChangePushurl: null,
    techCrtTime: seed.techCrtTime,
    techMntTime: seed.techMntTime,
    techVersion: seed.techVersion,
    taskId: null,
    runiuSnId: seed.runiuSnId,
    zhaohuId: null,
  };
}

const defaultDepartment =
  '招商银行/总行/信息技术部/零售应用研发中心/信用卡开发团队/信用卡发卡外围开发室/账务一组';

const sampleCreateRecords: SystemCreateRecord[] = [
  buildCreateRecord({
    id: 12408,
    applicant: '谢伟业/310798',
    processStatus: 'S',
    isFtcApp: false,
    systemName: 'test.2',
    systemChineseName: '信用卡核心 - 核心账务',
    systemArchNo: 'LL57.CAC',
    systemDesc: '<p>信用卡核心账务处理，包括利息 入账 账单 延滞 管制 等账务业务</p>',
    ownRoom: '992484/信用卡账务开发一室',
    ownGroup: '991750/账务二组',
    sysRiskLevel: 'A',
    department: defaultDepartment,
    approveName: '谢伟业/310798',
    runiuId: '1195553210',
    processResult: '1',
    techCrtTime: '2026-02-04T08:50:13.000+00:00',
    techMntTime: '2026-02-04T08:52:43.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2026020401625',
  }),
  buildCreateRecord({
    id: 12425,
    applicant: '谢伟业/310798',
    processStatus: 'P',
    isFtcApp: true,
    systemName: 'PAY',
    systemChineseName: '金融交易云支付',
    systemArchNo: 'LL57.PAY',
    systemDesc: '处理金融交易云的支付交易',
    ownRoom: '992484/信用卡账务开发一室',
    ownGroup: '991750/账务二组',
    sysRiskLevel: 'A',
    department: defaultDepartment,
    approveName: '刘涛/324985',
    runiuId: '1195589042',
    processResult: null,
    techCrtTime: '2026-02-10T02:15:00.000+00:00',
    techMntTime: '2026-02-10T02:15:00.000+00:00',
    techVersion: 1,
    runiuSnId: 'NO2026021000418',
  }),
  buildCreateRecord({
    id: 12396,
    applicant: '谢伟业/310798',
    processStatus: 'F',
    isFtcApp: false,
    systemName: 'RiskSandbox',
    systemChineseName: '金融交易云风控沙箱',
    systemArchNo: 'LL57.RSK',
    systemDesc: '风控规则压测与回归验证',
    ownRoom: '992485/信用卡风控开发室',
    ownGroup: '991762/风控一组',
    sysRiskLevel: 'B',
    department: defaultDepartment,
    approveName: '余甜/307281',
    runiuId: '1195491023',
    processResult: '0',
    techCrtTime: '2026-01-28T06:30:11.000+00:00',
    techMntTime: '2026-01-28T07:12:05.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2026012800982',
  }),
  buildCreateRecord({
    id: 12380,
    applicant: '谢伟业/310798',
    processStatus: 'S',
    isFtcApp: false,
    systemName: 'ParamPlat',
    systemChineseName: '统一参数管理平台',
    systemArchNo: 'LL57.PRM',
    systemDesc: '应用参数与数据库参数集中托管',
    ownRoom: '992484/信用卡账务开发一室',
    ownGroup: '991749/账务一组',
    sysRiskLevel: 'B',
    department: defaultDepartment,
    approveName: '谢伟业/310798',
    runiuId: '1195420188',
    processResult: '1',
    techCrtTime: '2026-01-21T03:18:40.000+00:00',
    techMntTime: '2026-01-21T03:25:19.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2026012100312',
  }),
  buildCreateRecord({
    id: 12362,
    applicant: '谢伟业/310798',
    processStatus: 'S',
    isFtcApp: false,
    systemName: 'CardBilling',
    systemChineseName: '信用卡账单中心',
    systemArchNo: 'LL57.BIL',
    systemDesc: '信用卡账单汇总、分期与出账管理',
    ownRoom: '992484/信用卡账务开发一室',
    ownGroup: '991750/账务二组',
    sysRiskLevel: 'A',
    department: defaultDepartment,
    approveName: '刘涛/324985',
    runiuId: '1195380914',
    processResult: '1',
    techCrtTime: '2026-01-16T09:04:22.000+00:00',
    techMntTime: '2026-01-16T09:11:08.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2026011601104',
  }),
  buildCreateRecord({
    id: 12349,
    applicant: '谢伟业/310798',
    processStatus: 'P',
    isFtcApp: false,
    systemName: 'OpsBridge',
    systemChineseName: '应用运维服务',
    systemArchNo: 'LL57.OPS',
    systemDesc: '管理应用运行监控与运维任务',
    ownRoom: '992490/信用卡基础平台室',
    ownGroup: '991780/运维平台组',
    sysRiskLevel: 'C',
    department: defaultDepartment,
    approveName: '晏露辉/AAFPDP',
    runiuId: '1195340776',
    processResult: null,
    techCrtTime: '2026-01-12T05:40:00.000+00:00',
    techMntTime: '2026-01-12T05:40:00.000+00:00',
    techVersion: 1,
    runiuSnId: 'NO2026011200655',
  }),
  buildCreateRecord({
    id: 12331,
    applicant: '谢伟业/310798',
    processStatus: 'S',
    isFtcApp: false,
    systemName: 'CardLimits',
    systemChineseName: '信用卡额度中心',
    systemArchNo: 'LL57.LMT',
    systemDesc: '授信额度核算与临额调整',
    ownRoom: '992484/信用卡账务开发一室',
    ownGroup: '991750/账务二组',
    sysRiskLevel: 'A',
    department: defaultDepartment,
    approveName: '谢伟业/310798',
    runiuId: '1195298810',
    processResult: '1',
    techCrtTime: '2026-01-08T01:22:15.000+00:00',
    techMntTime: '2026-01-08T01:30:44.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2026010800190',
  }),
  buildCreateRecord({
    id: 12315,
    applicant: '谢伟业/310798',
    processStatus: 'F',
    isFtcApp: false,
    systemName: 'LegacySync',
    systemChineseName: '历史参数同步服务',
    systemArchNo: 'LL57.LEG',
    systemDesc: '旧平台参数迁移过渡同步',
    ownRoom: '992490/信用卡基础平台室',
    ownGroup: '991780/运维平台组',
    sysRiskLevel: 'C',
    department: defaultDepartment,
    approveName: '余甜/307281',
    runiuId: '1195241009',
    processResult: '0',
    techCrtTime: '2026-01-03T07:14:50.000+00:00',
    techMntTime: '2026-01-03T08:02:12.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2026010300871',
  }),
  buildCreateRecord({
    id: 12298,
    applicant: '谢伟业/310798',
    processStatus: 'S',
    isFtcApp: false,
    systemName: 'MerchantHub',
    systemChineseName: '特约商户管理枢纽',
    systemArchNo: 'LL57.MCH',
    systemDesc: '商户准入、费率与结算参数管理',
    ownRoom: '992486/信用卡收单开发室',
    ownGroup: '991770/商户一组',
    sysRiskLevel: 'B',
    department: defaultDepartment,
    approveName: '刘涛/324985',
    runiuId: '1195190334',
    processResult: '1',
    techCrtTime: '2025-12-26T03:45:00.000+00:00',
    techMntTime: '2025-12-26T03:51:20.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2025122600503',
  }),
  buildCreateRecord({
    id: 12284,
    applicant: '谢伟业/310798',
    processStatus: 'S',
    isFtcApp: false,
    systemName: 'NotifyHub',
    systemChineseName: '信用卡消息通知中心',
    systemArchNo: 'LL57.NTF',
    systemDesc: '动账提醒与账单通知模板配置',
    ownRoom: '992487/信用卡渠道开发室',
    ownGroup: '991775/消息组',
    sysRiskLevel: 'B',
    department: defaultDepartment,
    approveName: '谢伟业/310798',
    runiuId: '1195140621',
    processResult: '1',
    techCrtTime: '2025-12-19T06:10:09.000+00:00',
    techMntTime: '2025-12-19T06:18:33.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2025121900740',
  }),
  buildCreateRecord({
    id: 12270,
    applicant: '谢伟业/310798',
    processStatus: 'S',
    isFtcApp: false,
    systemName: 'RewardsCenter',
    systemChineseName: '积分权益中心',
    systemArchNo: 'LL57.RWD',
    systemDesc: '营销活动积分计算与兑换规则',
    ownRoom: '992488/信用卡营销开发室',
    ownGroup: '991778/权益一组',
    sysRiskLevel: 'B',
    department: defaultDepartment,
    approveName: '余甜/307281',
    runiuId: '1195092415',
    processResult: '1',
    techCrtTime: '2025-12-11T02:05:30.000+00:00',
    techMntTime: '2025-12-11T02:12:00.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2025121100219',
  }),
  buildCreateRecord({
    id: 12255,
    applicant: '谢伟业/310798',
    processStatus: 'S',
    isFtcApp: true,
    systemName: 'CAC',
    systemChineseName: '信用卡核心账务',
    systemArchNo: 'LL57.CAC',
    systemDesc: '核心账务基础参数配置',
    ownRoom: '992484/信用卡账务开发一室',
    ownGroup: '991750/账务二组',
    sysRiskLevel: 'A',
    department: defaultDepartment,
    approveName: '谢伟业/310798',
    runiuId: '1195018832',
    processResult: '1',
    techCrtTime: '2025-12-02T04:00:00.000+00:00',
    techMntTime: '2025-12-02T04:06:15.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2025120200108',
  }),
  buildCreateRecord({
    id: 12240,
    applicant: '余甜/307281',
    processStatus: 'S',
    isFtcApp: false,
    systemName: 'BatchOps',
    systemChineseName: '批量调度中心',
    systemArchNo: 'LL57.BAT',
    systemDesc: '日终批处理作业参数',
    ownRoom: '992484/信用卡账务开发一室',
    ownGroup: '991750/账务二组',
    sysRiskLevel: 'B',
    department: defaultDepartment,
    approveName: '谢伟业/310798',
    runiuId: '1194980120',
    processResult: '1',
    techCrtTime: '2025-11-28T03:20:00.000+00:00',
    techMntTime: '2025-11-28T03:28:00.000+00:00',
    techVersion: 2,
    runiuSnId: 'NO2025112800305',
  }),
];

function createRecords() {
  return readMock<SystemCreateRecord[]>(createRecordsKey, sampleCreateRecords);
}

function recordSystemCreation(system: SystemInfo, user: LoginUser) {
  const list = createRecords();
  const nextId = list.reduce((max, item) => Math.max(max, item.id), 12400) + 1;
  const now = new Date().toISOString();
  const applicant = [user.userName, user.ystId].filter(Boolean).join('/');
  const created = buildCreateRecord({
    id: nextId,
    applicant,
    processStatus: 'S',
    isFtcApp: Boolean(system.isFtc),
    systemName: system.systemName,
    systemChineseName: system.systemChineseName,
    systemArchNo: system.systemArchNo,
    systemDesc: system.systemDesc,
    ownRoom: system.ownRoom,
    ownGroup: system.ownGroup,
    sysRiskLevel: system.sysRiskLevel,
    department: user.department,
    approveName: applicant,
    runiuId: String(1195600000 + nextId),
    processResult: '1',
    techCrtTime: now,
    techMntTime: now,
    techVersion: 1,
    runiuSnId: `NO${now.slice(0, 10).replaceAll('-', '')}${String(nextId).slice(-5)}`,
  });
  writeMock(createRecordsKey, [created, ...list]);
}

function matchesApplicantYstId(applicant: string, ystId: string) {
  const slashIndex = applicant.lastIndexOf('/');
  const candidate = (slashIndex >= 0 ? applicant.slice(slashIndex + 1) : applicant).trim();
  return candidate.toLocaleLowerCase() === ystId.trim().toLocaleLowerCase();
}

/** 按发起人一事通号筛选 CTSYS 新增流程记录并服务端分页。 */
export function systemCreateRecordPage(
  params: SystemCreateRecordPageParams,
): SystemCreateRecordPage {
  const filtered = createRecords().filter(
    (item) => item.processType === 'CTSYS' && matchesApplicantYstId(item.applicant, params.ystId),
  );
  const pageNum = Math.min(
    params.pageNum,
    Math.max(1, Math.ceil(filtered.length / params.pageSize)),
  );
  return {
    records: filtered.slice((pageNum - 1) * params.pageSize, pageNum * params.pageSize),
    total: filtered.length,
    pageNum,
    pageSize: params.pageSize,
  };
}
