import type { GlobalToken } from 'antd';
import type { SystemRole } from '@/types/systems';

/** 系统目录的角色文案。 */
export const systemRoleLabels: Record<SystemRole, string> = {
  V: '观察者',
  D: '开发者',
  R: '系统负责人',
};

/** 申请流程将 R 展示为系统管理员，链接仍使用原角色编码。 */
export const systemJoinRoleLabels: Record<SystemRole, string> = {
  ...systemRoleLabels,
  R: '系统管理员',
};

/** 申请弹窗与审批页共用的角色定位说明；V/D/R 暂不区分操作权限，仅描述身份定位。 */
export const systemRoleDescriptions: Record<SystemRole, string> = {
  V: '仅查看参数，不可编辑发布',
  D: '可编辑并发布系统参数',
  R: '编辑发布参数，管理系统成员',
};

/** 管理与筛选统一按职责顺序列出角色。 */
export const systemRoleOrder: readonly SystemRole[] = ['R', 'D', 'V'];

/** 角色图标与标签预设色按权限梯度区分：负责人金色、开发者靛蓝、观察者中性灰。 */
export const systemRoleTags: Record<SystemRole, { color?: 'gold' | 'geekblue'; icon: string }> = {
  R: { color: 'gold', icon: 'i-lucide-shield-check' },
  D: { color: 'geekblue', icon: 'i-lucide-code-xml' },
  V: { icon: 'i-lucide-eye' },
};

/** 结合当前 Ant Design 主题 token 计算角色的文字/图标色与浅底色，供目录、申请与成员模块共用。 */
export function getSystemRolePalette(
  token: Pick<
    GlobalToken,
    'gold1' | 'gold7' | 'geekblue1' | 'geekblue7' | 'colorFillSecondary' | 'colorTextSecondary'
  >,
): Record<SystemRole, { color: string; background: string }> {
  return {
    R: { color: token.gold7, background: token.gold1 },
    D: { color: token.geekblue7, background: token.geekblue1 },
    V: { color: token.colorTextSecondary, background: token.colorFillSecondary },
  };
}
