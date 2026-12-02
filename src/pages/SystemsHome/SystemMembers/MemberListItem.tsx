/** 单个系统成员行：展示角色头像、身份标签及角色切换与移除确认菜单。 */
import { App, Avatar, Button, Dropdown, Tag, Tooltip } from 'antd';
import type { SystemMember, SystemRole } from '@/types/systems';
import { systemRoleLabels, systemRoleOrder, systemRoleTags } from '@/utils/systemRoles';
import { useRoleColors } from './useRoleColors';

function removeConfirmCopy(member: SystemMember, isSelf: boolean, isLastOwner: boolean) {
  if (isSelf && isLastOwner) {
    return {
      title: '确定将自己移出此系统？',
      description: '你是当前唯一的系统负责人，移除后系统将无负责人且你将失去访问权限',
    };
  }
  if (isSelf) {
    return {
      title: '确定将自己移出此系统？',
      description: '移除后你将失去此系统的访问与管理权限',
    };
  }
  if (isLastOwner) {
    return {
      title: `确定移除 ${member.userName}？`,
      description: '该成员是当前唯一的系统负责人，移除后系统将无负责人管理',
    };
  }
  return {
    title: `确定移除 ${member.userName}？`,
    description: '移除后该成员将无法访问此系统',
  };
}

export default function MemberListItem({
  member,
  menuId,
  isSelf,
  isRecent,
  isLastOwner,
  busy,
  loading,
  onChangeRole,
  onRemove,
}: {
  member: SystemMember;
  menuId: string;
  isSelf: boolean;
  isRecent: boolean;
  isLastOwner: boolean;
  busy: boolean;
  loading: boolean;
  onChangeRole: (member: SystemMember, role: SystemRole) => void;
  onRemove: (member: SystemMember) => Promise<unknown>;
}) {
  const { modal } = App.useApp();
  const { roleIconColors, roleAvatarBackgrounds } = useRoleColors();

  return (
    <li className="flex items-center gap-3 px-3.5 py-2.5 transition-[background-color] duration-150 motion-reduce:transition-none hover:bg-hover has-[.ant-dropdown-open]:bg-hover">
      <Tooltip title={systemRoleLabels[member.role]}>
        <span role="img" aria-label={systemRoleLabels[member.role]} className="shrink-0">
          <Avatar
            size={36}
            style={{
              backgroundColor: roleAvatarBackgrounds[member.role],
              color: roleIconColors[member.role],
            }}
            icon={
              <span
                className={`${systemRoleTags[member.role].icon} size-18px`}
                aria-hidden="true"
              />
            }
          />
        </span>
      </Tooltip>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-14px leading-20px font-500 text-text">
            {member.userName}
          </span>
          {isSelf && (
            <Tag
              variant="filled"
              color="blue"
              className="m-0! shrink-0! px-1.5! text-11px! leading-18px! font-500!"
            >
              我
            </Tag>
          )}
          {isRecent && (
            <Tag
              variant="filled"
              color="green"
              className="m-0! shrink-0! px-1.5! text-11px! leading-18px! font-500!"
            >
              新增
            </Tag>
          )}
        </span>
        <span className="truncate text-12px leading-16px text-text-muted tabular-nums">
          {member.ystId}
        </span>
      </div>
      <Dropdown
        trigger={['click']}
        placement="bottomRight"
        disabled={busy}
        classNames={{
          item: 'min-h-34px rounded-control! px-2.5! [&.ant-dropdown-menu-item-selected]:font-500',
          itemTitle: 'px-2.5! pt-1! pb-1! text-12px! leading-18px!',
        }}
        menu={{
          id: menuId,
          className: 'min-w-164px p-1.5!',
          selectable: true,
          selectedKeys: [member.role],
          items: [
            {
              type: 'group',
              key: 'change-role',
              label: '修改角色',
              className: '[&>ul]:mx-0!',
              children: systemRoleOrder.map((role) => ({
                key: role,
                label: systemRoleLabels[role],
                icon: (
                  <span
                    className={`${systemRoleTags[role].icon} size-15px shrink-0`}
                    style={{ color: roleIconColors[role] }}
                    aria-hidden="true"
                  />
                ),
                extra:
                  role === member.role ? (
                    <span
                      className="i-lucide-check block size-14px text-accent-text"
                      aria-hidden="true"
                    />
                  ) : null,
                onClick: () => onChangeRole(member, role),
              })),
            },
            { type: 'divider', className: 'mx-1! my-1!' },
            {
              key: 'remove',
              label: '移除成员',
              danger: true,
              icon: <span className="i-lucide-user-minus size-15px shrink-0" aria-hidden="true" />,
              onClick: () => {
                if (busy) return;
                const { title, description } = removeConfirmCopy(member, isSelf, isLastOwner);
                modal.confirm({
                  title,
                  content: description,
                  centered: true,
                  okText: '移除',
                  cancelText: '取消',
                  okButtonProps: { danger: true },
                  focusable: { autoFocusButton: 'cancel' },
                  onOk: () => onRemove(member),
                });
              },
            },
          ],
        }}
      >
        <Button
          type="text"
          className="shrink-0 text-text-muted! [&.ant-dropdown-open]:bg-hover! [&.ant-dropdown-open]:text-text!"
          aria-label={`${member.userName} 更多操作`}
          disabled={busy}
          loading={loading}
          icon={<span className="i-lucide-ellipsis size-16px" aria-hidden="true" />}
        />
      </Dropdown>
    </li>
  );
}
