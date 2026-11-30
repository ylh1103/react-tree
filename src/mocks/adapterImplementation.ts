/** 模拟请求执行器：延迟、取消及各业务响应只在首次请求后加载。 */
import { readLoginUser } from '../utils/loginStorage.ts';
import { currentUserStorageKey } from '../utils/userStorage.ts';
import axios, { AxiosError, CanceledError, type AxiosAdapter, type AxiosResponse } from 'axios';
import { mockConfig } from './config.ts';

export const executeMockRequest: AxiosAdapter = async (config) => {
  // 显式绝对 URL 用于真实 HTTP 契约测试；模拟 API 只承接本项目相对地址。
  if (/^https?:\/\//.test(config.url!)) return axios.getAdapter(['xhr', 'http'])(config);
  const joinRequestsKey = currentUserStorageKey('system-join-requests');
  const systemWriter =
    ['/api/systems', '/api/systems/members'].includes(config.url!) &&
    ['post', 'patch', 'delete'].includes(config.method ?? '')
      ? readLoginUser()
      : null;
  await new Promise<void>((resolve, reject) => {
    if (config.signal?.aborted) {
      reject(new CanceledError());
      return;
    }
    const cleanup = () => {
      clearTimeout(timer);
      clearTimeout(timeoutTimer);
      config.signal?.removeEventListener?.('abort', abort);
    };
    const abort = () => {
      cleanup();
      reject(new CanceledError());
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, mockConfig.delayMs);
    const timeoutTimer = config.timeout
      ? setTimeout(() => {
          cleanup();
          reject(new AxiosError('模拟请求超时', 'ECONNABORTED', config));
        }, config.timeout)
      : undefined;
    config.signal?.addEventListener?.('abort', abort, { once: true });
  });
  const url = new URL(config.url!, 'http://mock.local');
  const method = config.method?.toUpperCase() ?? 'GET';
  const response = (data: unknown, status = 200): AxiosResponse => ({
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
  });
  const fail = (status: number, message: string): never => {
    throw new AxiosError(
      message,
      'ERR_BAD_RESPONSE',
      config,
      undefined,
      response({ message }, status),
    );
  };
  let body: Record<string, string> | undefined;
  try {
    body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  } catch {
    return fail(400, '请求 JSON 无效');
  }
  if (config.signal?.aborted) throw new CanceledError();
  if (url.pathname === '/api/user-settings') {
    const ystId = config.params?.ystId ?? url.searchParams.get('ystId');
    if (typeof ystId !== 'string' || !ystId.trim()) return fail(400, '缺少一事通 ID');
    const { readMockSettings, saveMockSettings } = await import('./preferences.ts');
    if (config.signal?.aborted) throw new CanceledError();
    const failure = config.headers.get('X-Mock-Error');
    if ((method === 'GET' && failure === 'load') || (method === 'PUT' && failure === 'save'))
      fail(503, '模拟设置服务暂时不可用');
    if (method === 'GET') return response({ userSetting: readMockSettings(ystId) });
    if (method === 'PUT') {
      const { settingsFromDocument } = await import('@/types/userSettings.ts');
      if (config.signal?.aborted) throw new CanceledError();
      try {
        settingsFromDocument(body?.userSetting ?? '');
        return response(saveMockSettings(ystId, body?.userSetting ?? ''));
      } catch {
        return fail(400, '用户设置格式错误');
      }
    }
    return fail(405, '不支持的请求方法');
  }
  const {
    allSystems,
    mySystems,
    systemPage,
    createSystem,
    accessSystem,
    requestSystemJoin,
    ftcSubsystem,
    subsystemMetadata,
    updateSystem,
    systemMembers,
    searchPersons,
    saveSystemMembers,
    removeSystemMember,
    systemCreateRecordPage,
  } = await import('./systemService.ts');
  if (config.signal?.aborted) throw new CanceledError();
  if (url.pathname === '/api/systems/create-records' && method === 'GET') {
    const param = (name: string) => config.params?.[name] ?? url.searchParams.get(name);
    const ystId = param('ystId');
    const pageNum = Number(param('pageNum') ?? 1);
    const pageSize = Number(param('pageSize') ?? 10);
    if (typeof ystId !== 'string' || !ystId.trim()) return fail(400, '缺少一事通 ID');
    if (
      !Number.isSafeInteger(pageNum) ||
      pageNum < 1 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 999
    )
      return fail(400, '分页参数无效');
    return response(systemCreateRecordPage({ ystId: ystId.trim(), pageNum, pageSize }));
  }
  if (url.pathname === '/api/systems/ftc-subsystem' && method === 'GET')
    return response(ftcSubsystem(String(config.params?.systemName ?? '')));
  if (url.pathname === '/api/systems/subsystem-metadata' && method === 'GET')
    return response(subsystemMetadata(String(config.params?.systemArchNo ?? '')));
  if (url.pathname === '/api/systems/persons' && method === 'GET')
    return response(searchPersons(String(config.params?.keyword ?? '')));
  if (url.pathname === '/api/systems/members') {
    const memberSystem = String(config.params?.systemName ?? '');
    if (method === 'GET') return response(systemMembers(memberSystem, fail));
    if (method === 'POST')
      return response(
        saveSystemMembers(
          (
            body as unknown as {
              operUserRefSystemList: import('@/types/systems').OperUserRefSystem[];
            }
          )?.operUserRefSystemList,
          systemWriter,
          fail,
        ),
      );
    if (method === 'DELETE')
      return response(
        removeSystemMember(memberSystem, String(config.params?.ystId ?? ''), systemWriter, fail),
      );
  }
  if (url.pathname === '/api/systems/mine' && method === 'GET') {
    if (mockConfig.systemAccessError)
      return fail(mockConfig.systemAccessError, '系统服务拒绝本次请求');
    return response(mySystems());
  }
  if (url.pathname === '/api/systems/page' && method === 'GET') {
    const param = (name: string) => config.params?.[name] ?? url.searchParams.get(name);
    const pageNum = Number(param('pageNum') ?? 1);
    const pageSize = Number(param('pageSize') ?? 8);
    const relation = param('userRelation');
    if (
      !Number.isSafeInteger(pageNum) ||
      pageNum < 1 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 999
    )
      return fail(400, '分页参数无效');
    if (relation != null && ![true, false, 'true', 'false'].includes(relation))
      return fail(400, '加入状态无效');
    if (param('keyword') && mockConfig.systemAccessError)
      return fail(mockConfig.systemAccessError, '系统服务拒绝本次请求');
    return response(
      systemPage({
        pageNum,
        pageSize,
        keyword: String(param('keyword') ?? ''),
        userRelation: relation == null ? undefined : relation === true || relation === 'true',
      }),
    );
  }
  if (url.pathname === '/api/systems/join-requests' && method === 'POST') {
    if (joinRequestsKey === 'system-join-requests:anonymous') return fail(401, '请先登录');
    if (typeof body?.systemName !== 'string' || !body.systemName.trim())
      return fail(400, '请选择要加入的系统');
    return response(requestSystemJoin(body.systemName, joinRequestsKey, fail));
  }
  if (url.pathname === '/api/systems') {
    if (method === 'GET') return response(allSystems());
    if (method === 'POST')
      return response(
        createSystem(
          body as unknown as import('@/types/systems').CreateSystemInput,
          fail,
          systemWriter,
        ),
        201,
      );
  }
  if (url.pathname === '/api/systems' && method === 'PATCH')
    return response(
      updateSystem(
        String(config.params?.systemName ?? ''),
        body as unknown as import('@/types/systems').UpdateSystemInput,
        systemWriter,
        fail,
      ),
    );
  const systemName = config.params?.systemName ?? url.searchParams.get('systemName');
  if (
    systemName &&
    [
      '/api/applications',
      '/api/applications/groups',
      '/api/applications/detail',
      '/api/applications/environments',
      '/api/parameters',
    ].includes(url.pathname)
  ) {
    const system = accessSystem(systemName, fail);
    if (
      ['/api/applications', '/api/applications/detail', '/api/applications/environments'].includes(
        url.pathname,
      )
    ) {
      const { mockApplicationCatalog } = await import('./applicationService.ts');
      const appName = config.params?.appName ?? url.searchParams.get('appName');
      const environmentModule =
        url.pathname === '/api/applications/environments'
          ? await import('./applicationEnvironments.ts')
          : undefined;
      if (config.signal?.aborted) throw new CanceledError();
      const catalog = mockApplicationCatalog(systemName, system.appCount);
      if (url.pathname === '/api/applications') {
        if (method === 'GET') return response([...catalog.items.values()]);
        if (method === 'POST' || method === 'PATCH') {
          return response(
            catalog.save(
              body as unknown as import('@/types/applications').ApplicationDetails,
              method === 'PATCH',
              fail,
            ),
            method === 'POST' ? 201 : 200,
          );
        }
      } else if (method === 'GET') {
        const app = catalog.details(appName);
        if (!app) return fail(404, '应用不存在或已移除');
        return response(
          environmentModule
            ? environmentModule.createMockApplicationEnvironments(systemName, appName, app.envTags)
            : app,
        );
      }
    }
    if (url.pathname === '/api/parameters' && method === 'GET') {
      const { createMockParameters } = await import('./parameters.ts');
      return response(
        system.paramTypeCount ? createMockParameters().slice(0, system.paramTypeCount) : [],
      );
    }
    if (url.pathname === '/api/applications/groups') {
      const { readMock, writeMock } = await import('./storage.ts');
      if (config.signal?.aborted) throw new CanceledError();
      if (method === 'GET')
        return response({ appGroupInfo: readMock(`groups:${systemName}`, null) });
      if (method === 'PUT') {
        writeMock(`groups:${systemName}`, body?.appGroupInfo ?? null);
        return response(undefined, 204);
      }
    }
    if (method === 'DELETE') fail(501, '应用删除接口尚未接入');
  }
  return fail(404, '模拟接口不存在');
};
