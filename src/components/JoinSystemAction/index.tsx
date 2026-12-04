/** 系统目录和无权限页同步展示申请入口，点击后再加载弹窗。 */
import { lazy, Suspense, useState } from 'react';
import { Button } from 'antd';
import type { SystemJoinTarget } from '@/types/systems';

const JoinSystemModal = lazy(() => import('./JoinSystemModal'));

export default function JoinSystemAction({
  system,
  primary = false,
}: {
  system: SystemJoinTarget;
  primary?: boolean;
}) {
  // 首次点击再加载弹窗 chunk，加载后交由 Modal.open 控制显隐以保留关闭过渡动画。
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);

  function openModal() {
    setMounted(true);
    setOpen(true);
  }

  return (
    <>
      {primary ? (
        <Button
          type="primary"
          aria-haspopup="dialog"
          className="h-44px! px-5!"
          icon={<span className="i-lucide-user-round-plus text-4" aria-hidden="true" />}
          onClick={openModal}
        >
          申请加入
        </Button>
      ) : (
        <a
          href="#"
          role="button"
          aria-haspopup="dialog"
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-control text-12px hover:underline layout-focus"
          aria-label={`申请加入 ${system.systemName}`}
          onClick={(event) => {
            event.preventDefault();
            openModal();
          }}
          onKeyDown={(event) => {
            if (event.key !== ' ') return;
            event.preventDefault();
            openModal();
          }}
        >
          <span className="i-lucide-user-round-plus size-12px" aria-hidden="true" />
          申请加入
        </a>
      )}
      {mounted && (
        <Suspense>
          <JoinSystemModal open={open} system={system} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
