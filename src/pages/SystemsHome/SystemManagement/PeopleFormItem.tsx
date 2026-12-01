/** 系统管理的人员字段，负责人员去重、数量展示和展开收起。 */
import { useId, useState } from 'react';
import { Button, Form, Tag } from 'antd';
import { peopleList } from '@/utils/systemPeople';

// 折叠时按字段容器宽度展示 2 或 4 人，按钮为隐藏人数保留独立空间。
const narrowPreviewLimit = 2;
const widePreviewLimit = 4;

type PersonItem = ReturnType<typeof peopleList>[number];

function uniquePeople(value: string | undefined): PersonItem[] {
  return [...new Map(peopleList(value).map((person) => [person.key, person])).values()];
}

/** 复用 Form.Item 统一标题与间距，以紧凑胶囊标签展示人员姓名与工号；人数较多时按可用宽度折叠。 */
export default function PeopleFormItem({
  className = '',
  label,
  tooltip,
  value,
  emptyText,
  collapsible = false,
}: {
  className?: string;
  label: string;
  tooltip?: string;
  value?: string;
  emptyText: string;
  collapsible?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const people = uniquePeople(value);
  const canCollapse = collapsible && people.length > narrowPreviewLimit;
  const collapsed = canCollapse && !expanded;
  const visible = collapsed ? people.slice(0, widePreviewLimit) : people;

  return (
    <Form.Item
      className={`${className} [&_.ant-form-item-control-input]:min-h-26px!`}
      tooltip={tooltip}
      label={
        <span className="inline-flex items-center gap-1.5">
          <span>{label}</span>
          {people.length > 1 && (
            <span className="inline-flex h-18px items-center rounded-full bg-watermark px-2 text-11px font-600 leading-none text-text-secondary tabular-nums [html[data-theme=dark]_&]:bg-white/10">
              {people.length}
            </span>
          )}
        </span>
      }
    >
      {people.length === 0 ? (
        <span className="inline-flex h-26px items-center text-13px leading-20px text-text-muted">
          {emptyText}
        </span>
      ) : (
        <div className="@container">
          <div className="flex items-start gap-1.5">
            <ul
              id={listId}
              className={`m-0 flex min-w-0 list-none items-center gap-1.5 p-0 ${
                expanded
                  ? 'max-h-108px flex-wrap overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]'
                  : collapsed
                    ? ''
                    : 'flex-wrap'
              }`}
            >
              {visible.map((person, index) => (
                <li
                  key={person.key}
                  className={
                    collapsed && index >= narrowPreviewLimit
                      ? 'hidden min-w-0 max-w-full @[520px]:block'
                      : 'min-w-0 max-w-full'
                  }
                >
                  <Tag
                    variant="filled"
                    title={person.id ? `${person.name} (${person.id})` : person.name}
                    className="m-0! inline-flex! h-26px! max-w-full! items-center gap-1.5 rounded-full! bg-[#f0f5fa]! px-2.5! py-0! text-13px! leading-none! [html[data-theme=dark]_&]:bg-[#3e4356]!"
                  >
                    <span className="truncate font-500 leading-20px text-text">{person.name}</span>
                    {person.id && (
                      <span className="shrink-0 text-12px leading-20px text-text-secondary tabular-nums">
                        {person.id}
                      </span>
                    )}
                  </Tag>
                </li>
              ))}
            </ul>
            {canCollapse && (
              <div
                className={
                  collapsed && people.length <= widePreviewLimit
                    ? 'shrink-0 @[520px]:hidden'
                    : 'shrink-0'
                }
              >
                <Button
                  color="primary"
                  variant="filled"
                  size="small"
                  aria-expanded={expanded}
                  aria-controls={listId}
                  className="h-26px! gap-0.5! rounded-full! pl-2.5! pr-2! text-12px! font-500! tabular-nums"
                  icon={
                    <span
                      className={`${expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'} size-12px`}
                      aria-hidden="true"
                    />
                  }
                  iconPlacement="end"
                  onClick={() => setExpanded((value) => !value)}
                >
                  {expanded ? (
                    '收起'
                  ) : (
                    <>
                      <span className="@[520px]:hidden">
                        +{people.length - narrowPreviewLimit} 人
                      </span>
                      <span className="hidden @[520px]:inline">
                        +{people.length - widePreviewLimit} 人
                      </span>
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </Form.Item>
  );
}
