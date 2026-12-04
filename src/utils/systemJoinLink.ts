/** 申请链接是只读分享内容，URL 中的字段不作为身份凭据或授权依据。 */
import { systemRoleLabels } from './systemRoles.ts';
import type { SystemRole } from '@/types/systems.ts';

export const systemJoinRequestRoute = 'system-join-request';

export interface SystemJoinLinkFields {
  ystId: string;
  userName: string;
  systemName: string;
  role: SystemRole;
}

/** 将 role 置于查询参数首位，切换角色时用户在截断的链接输入框中可直接看到 role 变化。 */
export function systemJoinRequestPath({ ystId, userName, systemName, role }: SystemJoinLinkFields) {
  const params = new URLSearchParams({ role, systemName, ystId, userName });
  return `/${systemJoinRequestRoute}?${params}`;
}

/** 读取申请链接中的必要字段；忽略旧链接可能携带的系统中文名，由审批页按服务端目录实时获取。 */
export function readSystemJoinLink(params: URLSearchParams): SystemJoinLinkFields | null {
  const ystId = params.get('ystId')?.trim() ?? '';
  const userName = params.get('userName')?.trim() ?? '';
  const systemName = params.get('systemName')?.trim() ?? '';
  const role = params.get('role')?.trim() ?? '';
  if (!ystId || !systemName || !role || !Object.hasOwn(systemRoleLabels, role)) {
    return null;
  }
  return { ystId, userName, systemName, role: role as SystemRole };
}
