/** 将当前 Ant Design 主题色板映射为系统角色的图标色与头像底色。 */
import { theme } from 'antd';
import type { SystemRole } from '@/types/systems';
import { getSystemRolePalette } from '@/utils/systemRoles';

export function useRoleColors() {
  const { token } = theme.useToken();
  const palette = getSystemRolePalette(token);
  const roleIconColors: Record<SystemRole, string> = {
    R: palette.R.color,
    D: palette.D.color,
    V: palette.V.color,
  };
  const roleAvatarBackgrounds: Record<SystemRole, string> = {
    R: palette.R.background,
    D: palette.D.background,
    V: palette.V.background,
  };
  return { roleIconColors, roleAvatarBackgrounds };
}
