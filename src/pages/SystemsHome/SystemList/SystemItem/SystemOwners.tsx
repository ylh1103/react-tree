import { Avatar, Button, Popover } from 'antd';
import { useId, useState } from 'react';
import { OverlayScroll } from '@/components/OverlayScroll';
import PersonChatButton from '@/components/PersonChatButton';
import { peopleList } from '@/utils/systemPeople';
import { systemAvatarTone } from '../../systemAppearance';

/** 整组头像共用一个可容纳交互内容的浮层，负责人编号供后续会话入口使用。 */
export default function SystemOwners({ value }: { value: string | undefined }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const people = peopleList(value);
  if (people.length === 0) {
    return <span className="shrink-0 text-12px text-text-muted">负责人未配置</span>;
  }

  const visiblePeople = people.slice(0, 3);
  const hiddenCount = people.length - visiblePeople.length;
  const ownerAvatarClassName = `${systemAvatarTone} text-12px!`;

  return (
    <div className="inline-flex shrink-0">
      <Popover
        placement="topLeft"
        arrow={false}
        trigger="click"
        open={open}
        onOpenChange={setOpen}
        // 浮层挂在按钮之后，Tab 按 DOM 顺序进入负责人列表。
        getPopupContainer={(trigger) => trigger.parentElement ?? trigger}
        title={
          <div className="flex items-center justify-between gap-3 px-2 pb-1">
            <span className="text-14px font-600">系统负责人</span>
            <span className="shrink-0 text-12px font-400 text-text-secondary tabular-nums">
              {people.length} 人
            </span>
          </div>
        }
        content={() => (
          <div inert={!open} className="w-232px max-w-[calc(100vw-48px)]">
            <OverlayScroll
              direction="vertical"
              label="系统负责人"
              className="max-h-[min(18.25rem,38dvh)]"
            >
              <ul id={listId} className="m-0 grid list-none gap-1 p-1">
                {people.map((person) => (
                  <li key={person.key} className="min-w-0">
                    <PersonChatButton
                      compact
                      name={person.name}
                      id={person.id}
                      initial={person.initial}
                    />
                  </li>
                ))}
              </ul>
            </OverlayScroll>
          </div>
        )}
      >
        <Button
          type="text"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-label={`负责人：${peopleNames(value)}`}
          className="h-auto! shrink-0 rounded-full! p-0! hover:bg-transparent! layout-focus"
        >
          <Avatar.Group size={24} aria-hidden="true">
            {visiblePeople.map((person) => (
              <Avatar key={person.key} className={ownerAvatarClassName}>
                {person.initial}
              </Avatar>
            ))}
            {hiddenCount > 0 && <Avatar className={ownerAvatarClassName}>+{hiddenCount}</Avatar>}
          </Avatar.Group>
        </Button>
      </Popover>
    </div>
  );
}

/** 目录展示姓名，完整的姓名/编号串仍在提示与详情中保留。 */
function peopleNames(value: string | undefined) {
  return (
    value
      ?.split(',')
      .map((person) => person.trim().split('/')[0])
      .filter(Boolean)
      .join('、') || '暂未配置'
  );
}
