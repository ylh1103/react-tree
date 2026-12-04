import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { QueryObserver } from '@tanstack/react-query';
import { SystemAccessError } from '../src/api/systems.ts';
import { httpClient } from '../src/http/request.ts';
import { mockConfig } from '../src/mocks/config.ts';
import { createDemoLoginUser } from '../src/mocks/login.ts';
import {
  buildReadyApprovalNotice,
  resolveApprovalPresentation,
  resolveJoinApprovalAccess,
  resolveJoinApprovalReview,
} from '../src/pages/SystemJoinRequest/approvalAccess.ts';
import { queryClient } from '../src/queries/client.ts';
import {
  mySystemsOptions,
  personSearchOptions,
  systemByNameOptions,
  systemMembersOptions,
} from '../src/queries/systems.ts';
import { loginPath, loginReturnTo } from '../src/router/middleware/login.ts';
import { preloadSystemJoinRequest } from '../src/router/site/loader.ts';
import { store } from '../src/store/index.ts';
import { setUserInfo } from '../src/store/slices/userSlice.ts';
import { readSystemJoinLink, systemJoinRequestPath } from '../src/utils/systemJoinLink.ts';

afterEach(() => {
  mockConfig.delayMs = 0;
  mockConfig.systemAccessError = null;
  queryClient.clear();
  store.dispatch(setUserInfo(null));
});

function makeMySystem(systemName, role, overrides = {}) {
  return {
    systemName,
    systemChineseName: `${systemName}中文名`,
    systemArchNo: `LL57.${systemName}`,
    systemDesc: '',
    appCount: 0,
    paramTypeCount: 0,
    systemCharges: '',
    ownRoom: '',
    ownGroup: '',
    sysRiskLevel: 'B',
    approverYstId: '',
    approverCharge: '',
    ystId: '310798',
    role,
    ...overrides,
  };
}

test('申请链接跨设备传递申请信息，登录回跳保留经过编码的值', () => {
  const request = {
    ystId: '工号+123',
    userName: '陈 & 李',
    systemName: 'PAY_01',
    role: 'D',
  };
  const sharePath = systemJoinRequestPath(request);
  assert.match(sharePath, /^\/system-join-request\?role=D&systemName=PAY_01&/);
  const loginUrl = new URL(loginPath(sharePath), 'https://example.test');
  const returnTo = loginReturnTo(loginUrl.searchParams.get('redirect'));
  assert.equal(returnTo, sharePath);
  assert.deepEqual(
    readSystemJoinLink(new URL(returnTo, 'https://example.test').searchParams),
    request,
  );
});

test('申请详情拒绝缺失字段及无效角色', () => {
  for (const query of [
    'systemName=CAC&role=V',
    'ystId=123&systemName=+&role=V',
    'ystId=123&systemName=CAC&role=toString',
  ]) {
    assert.equal(readSystemJoinLink(new URLSearchParams(query)), null);
  }
});

test('旧版申请链接缺少姓名或携带冗余 systemChineseName 时仍可正常读取', () => {
  assert.deepEqual(
    readSystemJoinLink(
      new URLSearchParams('ystId=123&systemName=CAC&systemChineseName=伪造名称&role=V'),
    ),
    {
      ystId: '123',
      userName: '',
      systemName: 'CAC',
      role: 'V',
    },
  );
});

test('平台管理员可直接审批任意有效系统的加入申请', () => {
  const access = resolveJoinApprovalAccess(
    'CCCMonitor',
    { ystId: '310798', userType: '0' },
    { status: 'pending', fetchStatus: 'idle' },
  );
  assert.deepEqual(access, { kind: 'allowed', via: 'platform-admin' });
});

test('目标系统的系统管理员（role=R）可审批该系统申请', () => {
  const cac = makeMySystem('CAC', 'R');
  const access = resolveJoinApprovalAccess(
    'CAC',
    { ystId: '310798', userType: '1' },
    { status: 'success', fetchStatus: 'idle', data: [cac, makeMySystem('ParamPlat', 'D')] },
  );
  assert.deepEqual(access, { kind: 'allowed', via: 'system-admin' });
});

test('普通用户非目标系统管理员时禁止审批并区分现有角色', () => {
  const systems = [
    makeMySystem('CAC', 'R'),
    makeMySystem('ParamPlat', 'D'),
    makeMySystem('CACTEST1', 'V', { systemCharges: '谢伟业/310798' }),
  ];

  assert.deepEqual(
    resolveJoinApprovalAccess(
      'ParamPlat',
      { ystId: '310798', userType: '1' },
      { status: 'success', fetchStatus: 'idle', data: systems },
    ),
    { kind: 'denied', reason: 'not-admin', currentRole: 'D' },
  );

  assert.deepEqual(
    resolveJoinApprovalAccess(
      'CACTEST1',
      { ystId: '310798', userType: '1' },
      { status: 'success', fetchStatus: 'idle', data: systems },
    ),
    { kind: 'denied', reason: 'not-admin', currentRole: 'V' },
  );

  assert.deepEqual(
    resolveJoinApprovalAccess(
      'CCCMonitor',
      { ystId: '310798', userType: '1' },
      { status: 'success', fetchStatus: 'idle', data: systems },
    ),
    { kind: 'denied', reason: 'not-admin', currentRole: null },
  );
});

test('普通用户校验在途、失败或身份缺失时默认关闭审批', () => {
  assert.deepEqual(
    resolveJoinApprovalAccess(
      'CAC',
      { ystId: '310798', userType: '1' },
      { status: 'success', fetchStatus: 'fetching', data: [makeMySystem('CAC', 'R')] },
    ),
    { kind: 'checking' },
  );

  assert.deepEqual(
    resolveJoinApprovalAccess(
      'CAC',
      { ystId: '310798', userType: '1' },
      { status: 'error', fetchStatus: 'idle', errorMessage: '网络异常' },
    ),
    { kind: 'error', message: '网络异常' },
  );

  assert.deepEqual(
    resolveJoinApprovalAccess('CAC', null, { status: 'success', fetchStatus: 'idle', data: [] }),
    { kind: 'denied', reason: 'unauthenticated', currentRole: null },
  );

  assert.deepEqual(
    resolveJoinApprovalAccess(
      '',
      { ystId: '310798', userType: '0' },
      {
        status: 'success',
        fetchStatus: 'idle',
        data: [],
      },
    ),
    { kind: 'invalid' },
  );
});

const idleSuccess = (data) => ({ status: 'success', fetchStatus: 'idle', data });
const idlePending = { status: 'pending', fetchStatus: 'idle' };
const samplePerson = {
  ystId: '307281',
  sapId: 'IT000001',
  userName: '余甜',
  orgName: '账务一室',
  position: null,
  leaderInfo: null,
  cmbUserType: null,
};

test('链接参数去除首尾空白，避免复制空格导致精确匹配失败', () => {
  assert.deepEqual(
    readSystemJoinLink(new URLSearchParams('ystId=+307281+&systemName=+CAC+&role=+D+')),
    {
      ystId: '307281',
      userName: '',
      systemName: 'CAC',
      role: 'D',
    },
  );
});

test('目标系统目录核验在途、404 或异常时均阻断审批', () => {
  const request = {
    ystId: '307281',
    userName: '余甜',
    systemName: 'MISSING_SYS',
    role: 'D',
  };

  const pendingLookup = resolveJoinApprovalReview({
    request,
    systemLookup: idlePending,
    membersQuery: idleSuccess([]),
    personQuery: idleSuccess([samplePerson]),
  });
  assert.equal(pendingLookup.kind, 'checking');

  const notFound = resolveJoinApprovalReview({
    request,
    systemLookup: {
      status: 'error',
      fetchStatus: 'idle',
      error: new SystemAccessError(404, '系统不存在'),
    },
    membersQuery: idlePending,
    personQuery: idlePending,
  });
  assert.equal(notFound.kind, 'system-not-found');

  const lookupError = resolveJoinApprovalReview({
    request,
    systemLookup: {
      status: 'error',
      fetchStatus: 'idle',
      errorMessage: '目录服务异常',
    },
    membersQuery: idleSuccess([]),
    personQuery: idleSuccess([samplePerson]),
  });
  assert.deepEqual(lookupError, { kind: 'error', message: '目录服务异常' });
});

test('申请人一事通号不存在于人员目录且非系统成员时阻断审批', () => {
  const cac = makeMySystem('CAC', 'R', { systemChineseName: '信用卡核心账务' });
  const review = resolveJoinApprovalReview({
    request: {
      ystId: '310797',
      userName: '谢伟业',
      systemName: 'CAC',
      role: 'D',
    },
    systemLookup: idleSuccess(cac),
    membersQuery: idleSuccess([]),
    personQuery: idleSuccess([]),
  });

  assert.equal(review.kind, 'applicant-not-found');
});

test('核验识别链接中篡改的姓名，并以服务端实名为准', () => {
  const cac = makeMySystem('CAC', 'R', { systemChineseName: '信用卡核心账务' });
  const review = resolveJoinApprovalReview({
    request: {
      ystId: '307281',
      userName: '冒充姓名',
      systemName: 'CAC',
      role: 'D',
    },
    systemLookup: idleSuccess(cac),
    membersQuery: idleSuccess([]),
    personQuery: idleSuccess([samplePerson]),
  });

  assert.deepEqual(review, {
    kind: 'ready',
    verifiedYstId: '307281',
    verifiedApplicantName: '余甜',
    nameMismatch: true,
    existingRole: null,
    isDemotingLastOwner: false,
  });
});

test('申请人已是同角色成员时阻止重复审批，不同角色时标记变更及唯一管理员降级风险', () => {
  const cac = makeMySystem('CAC', 'R', { systemChineseName: '信用卡核心账务' });
  const existingOwner = {
    ystId: '307281',
    userName: '余甜',
    systemName: 'CAC',
    role: 'R',
    approverUserId: ' ',
  };

  const sameRole = resolveJoinApprovalReview({
    request: {
      ystId: '307281',
      userName: '冒充姓名',
      systemName: 'CAC',
      role: 'R',
    },
    systemLookup: idleSuccess(cac),
    membersQuery: idleSuccess([existingOwner]),
    personQuery: idleSuccess([samplePerson]),
  });
  assert.equal(sameRole.kind, 'already-member');
  assert.equal(sameRole.currentRole, 'R');
  assert.equal(sameRole.nameMismatch, true);

  const sameRolePresentation = resolveApprovalPresentation({
    request: {
      ystId: '307281',
      userName: '冒充姓名',
      systemName: 'CAC',
      role: 'R',
    },
    approvedRecord: null,
    access: { kind: 'allowed', via: 'system-admin' },
    systemLookup: idleSuccess(cac),
    review: sameRole,
    isSelfRequest: false,
  });
  assert.equal(sameRolePresentation.canApprove, false);
  assert.equal(sameRolePresentation.notice?.tone, 'warning');
  assert.match(sameRolePresentation.notice?.text ?? '', /链接中的姓名与实名不一致/);
  assert.match(sameRolePresentation.notice?.text ?? '', /无需重复审批/);

  const demoteLastOwner = resolveJoinApprovalReview({
    request: {
      ystId: '307281',
      userName: '余甜',
      systemName: 'CAC',
      role: 'V',
    },
    systemLookup: idleSuccess(cac),
    membersQuery: idleSuccess([existingOwner]),
    personQuery: idleSuccess([samplePerson]),
  });
  assert.equal(demoteLastOwner.kind, 'ready');
  assert.equal(demoteLastOwner.existingRole, 'R');
  assert.equal(demoteLastOwner.isDemotingLastOwner, true);
});

test('非管理员态等待目标系统目录核验，避免先闪现无权限再跳变为系统不存在或吞掉目录异常', () => {
  const request = {
    ystId: '307281',
    userName: '余甜',
    systemName: 'MISSING_SYS',
    role: 'D',
  };
  const deniedAccess = { kind: 'denied', reason: 'not-admin', currentRole: null };

  const checking = resolveApprovalPresentation({
    request,
    approvedRecord: null,
    access: deniedAccess,
    systemLookup: { status: 'pending', fetchStatus: 'fetching' },
    review: null,
    isSelfRequest: false,
  });
  assert.equal(checking.isVerifying, true);
  assert.equal(checking.notice?.tone, 'checking');

  const notFound = resolveApprovalPresentation({
    request,
    approvedRecord: null,
    access: deniedAccess,
    systemLookup: {
      status: 'error',
      fetchStatus: 'idle',
      error: new SystemAccessError(404, '系统不存在'),
    },
    review: null,
    isSelfRequest: false,
  });
  assert.equal(notFound.isVerifying, false);
  assert.equal(notFound.notice?.tone, 'error');
  assert.equal(notFound.notice?.canRetry, false);
  assert.match(notFound.notice?.text ?? '', /目标系统不存在/);

  const lookupFailed = resolveApprovalPresentation({
    request,
    approvedRecord: null,
    access: deniedAccess,
    systemLookup: {
      status: 'error',
      fetchStatus: 'idle',
      errorMessage: '网络超时',
    },
    review: null,
    isSelfRequest: false,
  });
  assert.equal(lookupFailed.notice?.tone, 'error');
  assert.equal(lookupFailed.notice?.canRetry, true);
  assert.equal(lookupFailed.notice?.text, '网络超时');

  const confirmedDenied = resolveApprovalPresentation({
    request,
    approvedRecord: null,
    access: deniedAccess,
    systemLookup: idleSuccess(makeMySystem('CAC', 'D')),
    review: null,
    isSelfRequest: false,
  });
  assert.equal(confirmedDenied.notice?.tone, 'warning');
  assert.match(confirmedDenied.notice?.text ?? '', /仅该系统负责人或平台管理员可审批/);
});

test('复合风险提示同时保留实名差异与降级警告，本人降级也升级为警告态', () => {
  const combined = buildReadyApprovalNotice({
    review: {
      kind: 'ready',
      verifiedYstId: '307281',
      verifiedApplicantName: '余甜',
      nameMismatch: true,
      existingRole: 'R',
      isDemotingLastOwner: true,
    },
    targetRole: 'V',
    accessVia: 'platform-admin',
    isSelfRequest: false,
  });
  assert.equal(combined?.tone, 'warning');
  assert.match(combined?.text ?? '', /链接中的姓名与实名不一致/);
  assert.match(combined?.text ?? '', /唯一的系统负责人/);

  const selfDemotion = buildReadyApprovalNotice({
    review: {
      kind: 'ready',
      verifiedYstId: '310798',
      verifiedApplicantName: '谢伟业',
      nameMismatch: false,
      existingRole: 'R',
      isDemotingLastOwner: false,
    },
    targetRole: 'D',
    accessVia: 'system-admin',
    isSelfRequest: true,
  });
  assert.equal(selfDemotion?.tone, 'warning');
  assert.match(selfDemotion?.text ?? '', /失去系统管理权限/);
});

async function waitForIdleQueries() {
  for (let i = 0; i < 60; i += 1) {
    if (queryClient.isFetching() === 0) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      if (queryClient.isFetching() === 0) return;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function withRecordedRequests(run) {
  const baseAdapter = httpClient.defaults.adapter;
  const urls = [];
  httpClient.defaults.adapter = async (config) => {
    urls.push(config.url);
    return baseAdapter(config);
  };
  try {
    return await run(urls);
  } finally {
    httpClient.defaults.adapter = baseAdapter;
  }
}

test('路由预热对无效链接不发请求；平台管理员非阻塞并发预热三项核验', async () => {
  mockConfig.delayMs = 0;
  store.dispatch(setUserInfo(createDemoLoginUser('0')));

  await withRecordedRequests(async (urls) => {
    const invalidResult = preloadSystemJoinRequest({
      request: new Request('https://example.test/system-join-request?systemName=CAC'),
      params: {},
      context: undefined,
    });
    assert.equal(invalidResult, null);
    await waitForIdleQueries();
    assert.deepEqual(urls, []);

    const result = preloadSystemJoinRequest({
      request: new Request(
        'https://example.test/system-join-request?ystId=307281&userName=%E4%BD%99%E7%94%9C&systemName=CCCMonitor&role=D',
      ),
      params: {},
      context: undefined,
    });
    assert.equal(result, null);
    await waitForIdleQueries();

    assert.equal(urls.includes('/api/systems/mine'), false);
    assert.equal(urls.includes('/api/systems/page'), true);
    assert.equal(urls.includes('/api/systems/members'), true);
    assert.equal(urls.includes('/api/systems/persons'), true);
    assert.equal(
      queryClient.getQueryData(systemByNameOptions('CCCMonitor').queryKey)?.systemName,
      'CCCMonitor',
    );
    assert.ok(Array.isArray(queryClient.getQueryData(systemMembersOptions('CCCMonitor').queryKey)));
    assert.ok(Array.isArray(queryClient.getQueryData(personSearchOptions('307281').queryKey)));
  });
});

test('普通用户路由预热按角色决定是否链式预热，无权限或取消导航均不探测成员与人员', async () => {
  mockConfig.delayMs = 0;
  store.dispatch(setUserInfo(createDemoLoginUser('1')));

  // 无权限目标系统（CCCMonitor）：并行预热系统目录与我的系统，不触发成员与人员预热
  await withRecordedRequests(async (urls) => {
    const result = preloadSystemJoinRequest({
      request: new Request(
        'https://example.test/system-join-request?ystId=307281&systemName=CCCMonitor&role=D',
      ),
      params: {},
      context: undefined,
    });
    assert.equal(result, null);
    await waitForIdleQueries();

    assert.equal(urls.includes('/api/systems/page'), true);
    assert.equal(urls.includes('/api/systems/mine'), true);
    assert.equal(urls.includes('/api/systems/members'), false);
    assert.equal(urls.includes('/api/systems/persons'), false);
    assert.equal(
      queryClient.getQueryData(systemByNameOptions('CCCMonitor').queryKey)?.systemChineseName,
      '新核心监控系统',
    );
    assert.equal(queryClient.getQueryData(systemMembersOptions('CCCMonitor').queryKey), undefined);
    assert.equal(queryClient.getQueryData(personSearchOptions('307281').queryKey), undefined);
  });

  queryClient.clear();

  // 具备系统管理员（CAC role=R）：链式预热成员与人员
  await withRecordedRequests(async (urls) => {
    preloadSystemJoinRequest({
      request: new Request(
        'https://example.test/system-join-request?ystId=307281&systemName=CAC&role=D',
      ),
      params: {},
      context: undefined,
    });
    await waitForIdleQueries();

    assert.equal(urls.includes('/api/systems/page'), true);
    assert.equal(urls.includes('/api/systems/mine'), true);
    assert.equal(urls.includes('/api/systems/members'), true);
    assert.equal(urls.includes('/api/systems/persons'), true);
    assert.ok(Array.isArray(queryClient.getQueryData(mySystemsOptions('310798').queryKey)));
    assert.ok(Array.isArray(queryClient.getQueryData(systemMembersOptions('CAC').queryKey)));
  });

  queryClient.clear();

  // 导航在第一段返回前取消：不再继续链式预热第二段
  mockConfig.delayMs = 20;
  await withRecordedRequests(async (urls) => {
    const controller = new AbortController();
    preloadSystemJoinRequest({
      request: new Request(
        'https://example.test/system-join-request?ystId=307281&systemName=CAC&role=D',
        { signal: controller.signal },
      ),
      params: {},
      context: undefined,
    });
    controller.abort();
    await waitForIdleQueries();

    assert.equal(urls.includes('/api/systems/mine'), true);
    assert.equal(urls.includes('/api/systems/members'), false);
    assert.equal(urls.includes('/api/systems/persons'), false);
    assert.equal(queryClient.getQueryData(systemMembersOptions('CAC').queryKey), undefined);
  });
});

test('systemByNameOptions 按用户隔离缓存，成员查询二次启用时自动刷新旧缓存', async () => {
  assert.notDeepEqual(
    systemByNameOptions('CAC', 'userA').queryKey,
    systemByNameOptions('CAC', 'userB').queryKey,
  );

  // 预置旧成员缓存：先以 disabled 订阅，再模拟重试获权后切换为 enabled，应按 staleTime: 0 触发重拉
  queryClient.setQueryData(systemMembersOptions('CAC').queryKey, []);
  await withRecordedRequests(async (urls) => {
    const observer = new QueryObserver(queryClient, {
      ...systemMembersOptions('CAC'),
      enabled: false,
      refetchOnMount: false,
      retryOnMount: false,
    });
    const unsubscribe = observer.subscribe(() => {});
    assert.equal(urls.length, 0);

    observer.setOptions({
      ...systemMembersOptions('CAC'),
      enabled: true,
      refetchOnMount: false,
      retryOnMount: false,
    });
    await waitForIdleQueries();
    unsubscribe();

    assert.equal(urls.includes('/api/systems/members'), true);
  });
});
