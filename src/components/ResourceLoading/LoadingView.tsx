/** 加载画面的纯展示布局，供 HTML 静态生成与 React 图标回退共用；不读取 Store 或管理启动状态。 */
import type { ReactNode } from 'react';

/** children 传入实际图标；外层仅展示光学居中的无边框图标，读屏文案通过 sr-only 保留无障碍语义。 */
export function ResourceLoadingView({ children }: { children: ReactNode }) {
  return (
    <div
      className="box-border flex min-h-screen select-none items-center justify-center bg-canvas pb-[6vh] text-text"
      role="status"
      aria-busy="true"
    >
      <div
        className="flex h-[clamp(3.5rem,5vw,4.5rem)] w-[clamp(3.5rem,5vw,4.5rem)] items-center justify-center text-[clamp(3.5rem,5vw,4.5rem)]"
        aria-hidden="true"
      >
        {children}
      </div>
      <span className="sr-only">资源加载中…</span>
    </div>
  );
}
