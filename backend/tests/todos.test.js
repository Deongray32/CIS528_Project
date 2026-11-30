'use strict';

const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  ScanCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
} = require('@aws-sdk/lib-dynamodb');
const { ConditionalCheckFailedException } = require('@aws-sdk/client-dynamodb');
const { handler } = require('../src/handlers/todos');

const ddbMock = mockClient(DynamoDBDocumentClient);

function event(routeKey, { body, id } = {}) {
  return {
    routeKey,
    pathParameters: id ? { id } : undefined,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    isBase64Encoded: false,
  };
}

function conditionalFailure() {
  return new ConditionalCheckFailedException({ message: 'failed', $metadata: {} });
}

beforeEach(() => {
  ddbMock.reset();
  process.env.TABLE_NAME = 'TodosTable';
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('GET /api/todos', () => {
  test('returns all todos sorted by createdAt', async () => {
    ddbMock.on(ScanCommand).resolves({
      Items: [
        { id: '2', title: 'second', completed: false, createdAt: '2026-01-02T00:00:00.000Z' },
        { id: '1', title: 'first', completed: true, createdAt: '2026-01-01T00:00:00.000Z' },
      ],
    });

    const res = await handler(event('GET /api/todos'));

    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(res.body).map((t) => t.id)).toEqual(['1', '2']);
    expect(ddbMock.commandCalls(ScanCommand)[0].args[0].input.TableName).toBe('TodosTable');
  });

  test('follows pagination', async () => {
    ddbMock
      .on(ScanCommand)
      .resolvesOnce({ Items: [{ id: 'a', createdAt: '1' }], LastEvaluatedKey: { id: 'a' } })
      .resolvesOnce({ Items: [{ id: 'b', createdAt: '2' }] });

    const res = await handler(event('GET /api/todos'));

    expect(JSON.parse(res.body)).toHaveLength(2);
    expect(ddbMock.commandCalls(ScanCommand)).toHaveLength(2);
  });
});

describe('POST /api/todos', () => {
  test('creates a todo with a trimmed title', async () => {
    ddbMock.on(PutCommand).resolves({});

    const res = await handler(event('POST /api/todos', { body: { title: '  Buy milk  ' } }));
    const body = JSON.parse(res.body);

    expect(res.statusCode).toBe(201);
    expect(body).toMatchObject({ title: 'Buy milk', completed: false });
    expect(body.id).toEqual(expect.any(String));
    expect(ddbMock.commandCalls(PutCommand)[0].args[0].input.Item).toEqual(body);
  });

  test.each([
    ['missing body', undefined],
    ['invalid JSON', '{not json'],
    ['non-object JSON', '[1,2]'],
    ['missing title', {}],
    ['non-string title', { title: 42 }],
    ['blank title', { title: '   ' }],
    ['too long title', { title: 'x'.repeat(201) }],
  ])('rejects %s with 400', async (_name, body) => {
    const res = await handler(event('POST /api/todos', { body }));

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).message).toEqual(expect.any(String));
    expect(ddbMock.commandCalls(PutCommand)).toHaveLength(0);
  });

  test('decodes base64 bodies', async () => {
    ddbMock.on(PutCommand).resolves({});
    const req = event('POST /api/todos');
    req.body = Buffer.from(JSON.stringify({ title: 'encoded' })).toString('base64');
    req.isBase64Encoded = true;

    const res = await handler(req);

    expect(res.statusCode).toBe(201);
    expect(JSON.parse(res.body).title).toBe('encoded');
  });
});

describe('PUT /api/todos/{id}', () => {
  test('updates completed and title', async () => {
    const updated = { id: 'abc', title: 'New', completed: true };
    ddbMock.on(UpdateCommand).resolves({ Attributes: updated });

    const res = await handler(
      event('PUT /api/todos/{id}', { id: 'abc', body: { title: 'New', completed: true } }),
    );

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual(updated);
    const input = ddbMock.commandCalls(UpdateCommand)[0].args[0].input;
    expect(input.Key).toEqual({ id: 'abc' });
    expect(input.ConditionExpression).toBe('attribute_exists(id)');
    expect(input.ExpressionAttributeValues[':completed']).toBe(true);
    expect(input.ExpressionAttributeValues[':title']).toBe('New');
  });

  test('returns 404 when the todo does not exist', async () => {
    ddbMock.on(UpdateCommand).rejects(conditionalFailure());

    const res = await handler(event('PUT /api/todos/{id}', { id: 'nope', body: { completed: true } }));

    expect(res.statusCode).toBe(404);
  });

  test('rejects a non-boolean completed', async () => {
    const res = await handler(event('PUT /api/todos/{id}', { id: 'abc', body: { completed: 'yes' } }));

    expect(res.statusCode).toBe(400);
  });

  test('rejects an empty update', async () => {
    const res = await handler(event('PUT /api/todos/{id}', { id: 'abc', body: {} }));

    expect(res.statusCode).toBe(400);
  });

  test('rejects a missing id', async () => {
    const res = await handler(event('PUT /api/todos/{id}', { body: { completed: true } }));

    expect(res.statusCode).toBe(400);
  });
});

describe('DELETE /api/todos/{id}', () => {
  test('deletes a todo and returns 204', async () => {
    ddbMock.on(DeleteCommand).resolves({});

    const res = await handler(event('DELETE /api/todos/{id}', { id: 'abc' }));

    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect(ddbMock.commandCalls(DeleteCommand)[0].args[0].input.Key).toEqual({ id: 'abc' });
  });

  test('returns 404 when the todo does not exist', async () => {
    ddbMock.on(DeleteCommand).rejects(conditionalFailure());

    const res = await handler(event('DELETE /api/todos/{id}', { id: 'nope' }));

    expect(res.statusCode).toBe(404);
  });
});

describe('errors and routing', () => {
  test('unknown routes return 404', async () => {
    const res = await handler(event('PATCH /api/todos'));

    expect(res.statusCode).toBe(404);
  });

  test('unexpected DynamoDB errors return 500 without leaking details', async () => {
    ddbMock.on(ScanCommand).rejects(new Error('boom'));

    const res = await handler(event('GET /api/todos'));

    expect(res.statusCode).toBe(500);
    expect(JSON.parse(res.body)).toEqual({ message: 'Internal server error' });
  });
});
