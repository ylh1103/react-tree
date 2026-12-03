/**
 * 站点路由的轻量预热 loader：与懒加载页面模块并行发起首屏核验请求，不阻塞卡片渲染。
 * 错误留在 Query 缓存状态中由页面展示与重试，不在此处抛出阻断整个页面。
 */
import type { LoaderFunctionArgs } from 'react-router';
import { queryClient } from '@/queries/client.ts';
import {
  mySystemsOptions,
  personSearchOptions,
  systemByNameOptions,
  systemMembersOptions,
} from '@/queries/systems.ts';
import { store } from '@/store/index.ts';
import { readSystemJoinLink } from '@/utils/systemJoinLink.ts';

/**
 * 审批页非阻塞预热：
 * - 所有已登录用户并行预热目标系统目录（统一以服务端确认系统存在及真实中文名）；
 * - 平台管理员同步并发预热成员清单与人员检索；
 * - 普通用户同步刷新「我的系统」，确认具备该系统管理员（role === 'R'）且导航未取消后再链式预热成员与人员。
 */
export function preloadSystemJoinRequest({ request }: LoaderFunctionArgs) {
  request.signal.throwIfAborted();
  const joinRequest = readSystemJoinLink(new URL(request.url).searchParams);
  if (!joinRequest) return null;

  const user = store.getState().user.userInfo;
  if (!user) return null;

  void queryClient
    .query({ ...systemByNameOptions(joinRequest.systemName, user.ystId), staleTime: 0 })
    .catch(() => {});

  const prefetchTarget = () => {
    void queryClient
      .query({ ...systemMembersOptions(joinRequest.systemName), staleTime: 0 })
      .catch(() => {});
    void queryClient.query(personSearchOptions(joinRequest.ystId)).catch(() => {});
  };

  if (user.userType === '0') {
    prefetchTarget();
    return null;
  }

  if (user.userType === '1' && user.ystId.trim()) {
    void queryClient
      .query({ ...mySystemsOptions(user.ystId), staleTime: 0 })
      .then((systems) => {
        if (request.signal.aborted) return;
        const isSystemAdmin = systems.some(
          (item) => item.systemName === joinRequest.systemName && item.role === 'R',
        );
        if (isSystemAdmin) prefetchTarget();
      })
      .catch(() => {});
  }

  return null;
}
