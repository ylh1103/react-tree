/** 人员卡片：头像、姓名、编号与会话入口，供负责人、审批人列表和申请弹窗统一使用。 */
import { App, Avatar, Button } from 'antd';

interface PersonChatButtonProps {
  name: string;
  id?: string;
  initial: string;
  /** 紧凑尺寸，用于浮层等空间有限的场景。 */
  compact?: boolean;
}

export default function PersonChatButton({
  name,
  id,
  initial,
  compact = false,
}: PersonChatButtonProps) {
  const { message } = App.useApp();
  return (
    <Button
      type="text"
      block
      className={`group scroll-m-1 h-auto! min-w-0! justify-start! gap-2.5! rounded-ui! border! border-solid! border-border-subtle! bg-surface! ${compact ? 'min-h-44px! px-2.5! py-1!' : 'min-h-54px! px-3! py-2!'} text-left! transition-[border-color,background-color] duration-150 motion-reduce:transition-none hover:border-accent-border-hover! hover:bg-hover! layout-focus`}
      aria-label={`打开与 ${name}${id ? `（${id}）` : ''} 的会话`}
      // 会话功能接入后在此打开对话窗口。
      onClick={() => void message.info('会话功能尚未接入')}
    >
      <Avatar
        size={compact ? 28 : 32}
        className="shrink-0 bg-hover! text-13px! font-600! text-accent-text!"
        aria-hidden="true"
      >
        {initial}
      </Avatar>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-13px font-600 leading-18px text-text" title={name}>
          {name}
        </span>
        {id && (
          <span className="truncate text-12px leading-16px text-text-muted tabular-nums">{id}</span>
        )}
      </span>
      <img
        src="https://zhaohu.paas.cmbchina.com/images/logo-1x.png"
        alt=""
        className={`box-border ${compact ? 'size-5.5 p-0.5' : 'size-6 p-0.5'} shrink-0 rounded-full object-contain opacity-65 saturate-65 transition-[opacity,filter,background-color] duration-150 motion-reduce:transition-none group-hover:bg-surface group-hover:opacity-100 group-hover:saturate-100 group-focus-visible:opacity-100 group-focus-visible:saturate-100`}
      />
    </Button>
  );
}
