/**
 * 协调 HTML 启动画面与 React 挂载，只管理插件标记了 data-bootstrap-stylesheet 的主样式链接。
 * 插件先将链接设为 media="print"，避免主 CSS 阻塞内联画面绘制；下载结束后恢复为 all。
 * 头部脚本负责恢复样式并记录结果，React 入口负责等待剩余链接；页面懒加载样式仍交给 Vite 管理。
 * 完成标记只表示无需继续等待，加载失败或超时也允许应用启动。
 */

const bootstrapStylesTimeout = 15_000;

/** 头部脚本与入口共用同一交接操作，设置完成标记前先把样式切到屏幕媒体。 */
export function completeBootstrapStylesheet(link: HTMLLinkElement) {
  link.media = 'all';
  link.dataset.bootstrapReady = 'true';
}

/**
 * 在 HTML 头部同步安装资源监听后立即返回，不等待 CSS 下载，也不挂载 React。
 * 监听先于样式链接解析和 React 入口执行，避免 CSS 提前加载完成后，入口错过其 load/error 事件。
 * 构建插件通过 toString 内联本函数，共用的完成操作由参数注入。
 */
export function startBootstrapStyles(complete: typeof completeBootstrapStylesheet) {
  const stop = () => {
    document.removeEventListener('load', finish, true);
    document.removeEventListener('error', finish, true);
    document.removeEventListener('DOMContentLoaded', cleanup);
    document.removeEventListener('app:bootstrap-complete', stop);
  };
  const cleanup = () => {
    // 必须同时满足：HTML 已解析完，且找不到带启动标记但尚无完成标记的链接。
    // 解析期间后面还可能出现新链接，因此当前链接全部结束也不能提前停止监听。
    if (
      document.readyState !== 'loading' &&
      !document.querySelector('link[data-bootstrap-stylesheet]:not([data-bootstrap-ready])')
    ) {
      stop();
    }
  };
  const finish = (event: Event) => {
    const link = event.target as HTMLLinkElement | null;
    // document 会收到其他资源的事件，只处理由插件标记且尚未处理过的链接。
    if (
      link?.tagName !== 'LINK' ||
      !link.hasAttribute('data-bootstrap-stylesheet') ||
      link.dataset.bootstrapReady
    )
      return;
    complete(link);
    cleanup();
  };
  // 资源的 load/error 不冒泡，使用捕获监听统一接收后续链接的事件，无需逐个绑定。
  document.addEventListener('load', finish, true);
  document.addEventListener('error', finish, true);
  // HTML 解析完后再检查一次，覆盖资源更早结束或没有目标链接的情况。
  // 若仍有链接在下载，则留给后续 finish 清理；once 只自动移除此 DOMContentLoaded 监听。
  document.addEventListener('DOMContentLoaded', cleanup, { once: true });
  // 入口可能通过缓存或超时完成交接，未收到资源事件的头部监听也随画面移除。
  document.addEventListener('app:bootstrap-complete', stop, { once: true });
}

/**
 * React 入口在挂载前调用，返回等待所有目标链接结束的 Promise；不等待配置接口或路由请求。
 * 已创建样式表的链接先恢复屏幕样式再通过；其余链接在加载、失败或等待超时后完成交接。
 * 超时从入口开始等待时计算，切换媒体条件后仍允许迟到的样式应用到页面。
 */
export function waitForBootstrapStyles(): Promise<void[]> {
  return Promise.all(
    [...document.querySelectorAll<HTMLLinkElement>('link[data-bootstrap-stylesheet]')].map(
      (link) =>
        new Promise<void>((resolve) => {
          if (link.dataset.bootstrapReady) {
            resolve();
            return;
          }
          if (link.sheet) {
            completeBootstrapStylesheet(link);
            resolve();
            return;
          }
          const finish = () => {
            clearTimeout(timer);
            link.removeEventListener('load', finish);
            link.removeEventListener('error', finish);
            if (!link.dataset.bootstrapReady) completeBootstrapStylesheet(link);
            resolve();
          };
          const timer = setTimeout(finish, bootstrapStylesTimeout);
          link.addEventListener('load', finish, { once: true });
          link.addEventListener('error', finish, { once: true });
        }),
    ),
  );
}
