'use strict';

const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { handler } = require('../src/handlers/api');
const { version: packageVersion } = require('../package.json');

const ddbMock = mockClient(DynamoDBDocumentClient);

const VERSION_VARS = [
  'COMMIT_SHA',
  'COMMIT_MESSAGE',
  'COMMIT_AUTHOR',
  'DEPLOYED_AT',
  'RUN_ID',
  'RUN_NUMBER',
  'RUN_URL',
  'REPO_URL',
  'ENVIRONMENT_NAME',
  'AWS_REGION',
];

function event(routeKey, query) {
  return { routeKey, rawPath: routeKey.split(' ')[1], queryStringParameters: query };
}

beforeEach(() => {
  ddbMock.reset();
  process.env.TABLE_NAME = 'DeploymentsTable';
  for (const name of VERSION_VARS) delete process.env[name];
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('GET /api/health', () => {
  test('returns ok without touching DynamoDB', async () => {
    const res = await handler(event('GET /api/health'));

    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toBe('application/json');
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(JSON.parse(res.body)).toEqual({ status: 'ok', time: expect.any(String) });
    expect(ddbMock.calls()).toHaveLength(0);
  });
});

describe('GET /api/version', () => {
  test('reports the deployment baked into the environment', async () => {
    Object.assign(process.env, {
      COMMIT_SHA: '0123456789abcdef0123456789abcdef01234567',
      COMMIT_MESSAGE: 'Add deployment history table',
      COMMIT_AUTHOR: 'Deon Gray',
      DEPLOYED_AT: '2026-11-30T12:00:00Z',
      RUN_ID: '123456',
      RUN_NUMBER: '42',
      RUN_URL: 'https://github.com/o/r/actions/runs/123456',
      REPO_URL: 'https://github.com/o/r',
      ENVIRONMENT_NAME: 'production',
      AWS_REGION: 'us-east-2',
    });

    const res = await handler(event('GET /api/version'));

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      commitSha: '0123456789abcdef0123456789abcdef01234567',
      shortSha: '0123456',
      commitMessage: 'Add deployment history table',
      commitAuthor: 'Deon Gray',
      deployedAt: '2026-11-30T12:00:00Z',
      runId: '123456',
      runNumber: '42',
      runUrl: 'https://github.com/o/r/actions/runs/123456',
      repoUrl: 'https://github.com/o/r',
      environment: 'production',
      region: 'us-east-2',
      appVersion: packageVersion,
    });
  });

  test('falls back to "local" values outside the pipeline', async () => {
    const body = JSON.parse((await handler(event('GET /api/version'))).body);

    expect(body).toMatchObject({
      commitSha: 'local',
      shortSha: 'local',
      deployedAt: 'local',
      runId: 'local',
      environment: 'local',
      region: 'local',
      runUrl: '',
    });
  });
});

describe('GET /api/deployments', () => {
  test('queries newest first and strips the key attributes', async () => {
    ddbMock.on(QueryCommand).resolves({
      Items: [
        { pk: 'DEPLOY', sk: '2026-11-30T12:00:00Z#2', shortSha: 'bbbbbbb', deployedAt: '2026-11-30T12:00:00Z' },
        { pk: 'DEPLOY', sk: '2026-11-29T12:00:00Z#1', shortSha: 'aaaaaaa', deployedAt: '2026-11-29T12:00:00Z' },
      ],
    });

    const res = await handler(event('GET /api/deployments'));

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual([
      { shortSha: 'bbbbbbb', deployedAt: '2026-11-30T12:00:00Z' },
      { shortSha: 'aaaaaaa', deployedAt: '2026-11-29T12:00:00Z' },
    ]);
    const input = ddbMock.commandCalls(QueryCommand)[0].args[0].input;
    expect(input).toMatchObject({
      TableName: 'DeploymentsTable',
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': 'DEPLOY' },
      ScanIndexForward: false,
      Limit: 50,
    });
  });

  test('returns an empty list when nothing has been deployed yet', async () => {
    ddbMock.on(QueryCommand).resolves({});

    const res = await handler(event('GET /api/deployments'));

    expect(JSON.parse(res.body)).toEqual([]);
  });

  test('honours a valid limit', async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [] });

    await handler(event('GET /api/deployments', { limit: '5' }));

    expect(ddbMock.commandCalls(QueryCommand)[0].args[0].input.Limit).toBe(5);
  });

  test.each(['0', '51', 'abc', '2.5', ''])('rejects limit=%p with 400', async (limit) => {
    const res = await handler(event('GET /api/deployments', { limit }));

    expect(res.statusCode).toBe(400);
    expect(ddbMock.calls()).toHaveLength(0);
  });

  test('unexpected DynamoDB errors return 500 without leaking details', async () => {
    ddbMock.on(QueryCommand).rejects(new Error('boom'));

    const res = await handler(event('GET /api/deployments'));

    expect(res.statusCode).toBe(500);
    expect(JSON.parse(res.body)).toEqual({ message: 'Internal server error' });
  });
});

describe('routing', () => {
  test.each(['POST /api/deployments', 'PUT /api/deployments', 'DELETE /api/deployments', 'GET /api/todos'])(
    '%s is not a route',
    async (routeKey) => {
      const res = await handler(event(routeKey));

      expect(res.statusCode).toBe(404);
      expect(ddbMock.calls()).toHaveLength(0);
    },
  );
});
