/** 系统人员管理弹窗：装配添加成员与当前成员两个区域，并统一控制提交期间的关闭锁定。 */
import { useState } from 'react';
import { Alert, Button, Modal } from 'antd';
import type { SystemInfo } from '@/types/systems';
import AddMembersSection from './AddMembersSection';
import CurrentMembersSection from './CurrentMembersSection';
import { useSystemMembers } from './useSystemMembers';

export default function SystemMembersModal({
  open,
  system,
  onClose,
  afterClose,
}: {
  open: boolean;
  system: SystemInfo;
  onClose: () => void;
  afterClose?: () => void;
}) {
  const [searchPopupOpen, setSearchPopupOpen] = useState(false);
  const systemName = system.systemName;
  const chineseName = system.systemChineseName?.trim();
  const state = useSystemMembers(systemName);

  return (
    <Modal
      open={open}
      centered
      width="min(760px, calc(100vw - 32px))"
      title={
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 pr-6">
          <span className="text-18px font-600 leading-26px text-text">人员管理 · {systemName}</span>
          {chineseName && (
            <span className="truncate text-13px font-400 leading-20px text-text-secondary">
              {chineseName}
            </span>
          )}
        </div>
      }
      footer={null}
      onCancel={() => {
        if (!state.busy) onClose();
      }}
      afterClose={afterClose}
      mask={{ closable: !state.busy }}
      closable={!state.busy}
      keyboard={!state.busy && !searchPopupOpen}
      classNames={{ body: 'pt-3!' }}
    >
      <AddMembersSection
        memberById={state.memberById}
        busy={state.busy}
        adding={state.addingBatch}
        onSearchPopupOpenChange={setSearchPopupOpen}
        onAdd={state.addMembers}
      />

      {state.error && (
        <Alert
          className="mb-4!"
          type="error"
          showIcon
          title={state.error.message}
          action={
            <Button size="small" onClick={() => void state.refetch()}>
              重试
            </Button>
          }
        />
      )}

      <CurrentMembersSection
        listRef={state.listRef}
        isPending={state.isPending}
        totalCount={state.totalCount}
        filteredMembers={state.filteredMembers}
        roleCounts={state.roleCounts}
        recentSet={state.recentSet}
        currentUserYstId={state.currentUserYstId}
        filters={state.filters}
        busy={state.busy}
        isMemberActionPending={state.isMemberActionPending}
        onChangeRole={state.updateMemberRole}
        onRemove={state.removeMember}
      />
    </Modal>
  );
}
