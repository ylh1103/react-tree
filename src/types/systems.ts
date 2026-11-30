/** 系统业务资料，不包含当前访问者的用户信息或个人角色。 */
export interface SystemInfo {
  systemName: string;
  /** 旧目录记录未保存类型时按普通系统处理。 */
  isFtc?: boolean;
  systemChineseName: string;
  systemArchNo: string;
  systemDesc: string;
  appCount: number;
  paramTypeCount: number;
  systemCharges: string;
  ownRoom: string;
  ownGroup: string;
  sysRiskLevel: string;
  approverYstId: string;
  approverCharge: string;
}

/** 生成加入申请和展示负责人所需的系统资料。 */
export type SystemJoinTarget = Pick<
  SystemInfo,
  'systemName' | 'systemChineseName' | 'systemCharges'
>;

/** 系统关系由接口明确返回，用于目录展示和管理入口，不替代工作区访问校验。 */
export type SystemRole = 'V' | 'D' | 'R';

/** 我的系统包含本系统的关系资料；不据此构造登录身份或全局权限。 */
export interface MySystemInfo extends SystemInfo {
  ystId: string;
  role: SystemRole;
}

/** 工作区保留系统查询的加入状态，以及接口可能额外返回的人员编号与角色。 */
export type SystemAccessInfo = AllSystemInfo & Partial<Pick<MySystemInfo, 'ystId' | 'role'>>;

/** 全部系统的加入状态独立于角色，不从负责人或组织信息推导。 */
export interface AllSystemInfo extends SystemInfo {
  userRelation: boolean;
}

/** 所有系统的服务端分页条件；页码从 1 开始，筛选发生在服务端分页之前。 */
export interface SystemPageParams {
  pageNum: number;
  pageSize: number;
  keyword: string;
  userRelation?: boolean;
}

/** total 为筛选后的全量数量，records 仅包含当前页，页面不可再次切片或过滤。 */
export interface SystemPage {
  records: AllSystemInfo[];
  total: number;
  pageNum: number;
  pageSize: number;
}

/** 创建系统只提交业务字段，不从前端用户资料填充负责人。 */
interface LegacyCreateSystemInput {
  isFtc?: undefined;
  systemName: string;
  systemChineseName: string;
  systemArchNo: string;
  systemDesc?: string;
  ownRoom?: string;
  ownGroup?: string;
  sysRiskLevel?: 'A' | 'B' | 'C' | 'D';
  approverCharge?: string;
}

/** 新表单只提交可写字段，目录属性由服务端按编码读取。 */
export type CreateSystemInput =
  LegacyCreateSystemInput | (UpdateSystemInput & { systemName: string; isFtc: boolean });

export interface UpdateSystemInput {
  systemArchNo: string;
  systemDesc?: string;
}

export type SubsystemMetadata = Pick<
  SystemInfo,
  'systemChineseName' | 'sysRiskLevel' | 'ownRoom' | 'ownGroup' | 'systemDesc'
>;

export interface ParameterType {
  paramTypeName: string;
  displayName: string;
  description: string;
}

/** 系统成员；approverUserId 为空白字符串表示未指定审批人，本模块不修改审批人。 */
export interface SystemMember {
  ystId: string;
  userName: string;
  systemName: string;
  role: SystemRole;
  approverUserId: string;
}

/** 一事通人员检索结果，用于挑选待添加成员。 */
export interface PersonCandidate {
  ystId: string;
  sapId: string;
  userName: string;
  orgName: string;
  position: string | null;
  leaderInfo: string | null;
  cmbUserType: string | null;
}

/** 添加与角色变更共用的写入项。 */
export interface OperUserRefSystem {
  role: SystemRole;
  ystId: string;
  userName: string;
  systemName: string;
}

/** 系统新增申请状态：P 流程中、S 成功、F 失败。 */
export type SystemCreateProcessStatus = 'P' | 'S' | 'F';

/** 新增记录 processParam JSON 字符串反序列化后的系统申请字段。 */
export interface SystemCreateProcessParam {
  isFtcApp?: boolean;
  systemName?: string;
  systemChineseName?: string;
  systemArchNo?: string;
  systemDesc?: string;
  ownRoom?: string;
  ownGroup?: string;
  sysRiskLevel?: string;
  department?: string;
}

/** 按一事通号查询到的系统新增流程记录。 */
export interface SystemCreateRecord {
  id: number;
  applicant: string;
  processType: string;
  processStatus: SystemCreateProcessStatus;
  /** 序列化后的系统申请详情 JSON。 */
  processParam: string;
  approveName: string | null;
  runiuId: string | null;
  processResult: string | null;
  paramChangePushId: string | null;
  paramChangePushurl: string | null;
  techCrtTime: string;
  techMntTime: string;
  techVersion: number;
  taskId: string | null;
  runiuSnId: string | null;
  zhaohuId: string | null;
}

/** 新增记录按发起人一事通号服务端分页。 */
export interface SystemCreateRecordPageParams {
  ystId: string;
  pageNum: number;
  pageSize: number;
}

export interface SystemCreateRecordPage {
  records: SystemCreateRecord[];
  total: number;
  pageNum: number;
  pageSize: number;
}
