'use strict';

const { randomUUID } = require('node:crypto');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  ScanCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
} = require('@aws-sdk/lib-dynamodb');
const { serveStatic } = require('../static');

const MAX_TITLE_LENGTH = 200;

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: body === undefined ? '' : JSON.stringify(body),
  };
}

function tableName() {
  const name = process.env.TABLE_NAME;
  if (!name) {
    throw new Error('TABLE_NAME environment variable is not set');
  }
  return name;
}

function parseBody(event) {
  if (!event.body) {
    throw new HttpError(400, 'Request body is required');
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'Request body must be a JSON object');
  }
  return parsed;
}

function validateTitle(title) {
  if (typeof title !== 'string') {
    throw new HttpError(400, 'title must be a string');
  }
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    throw new HttpError(400, 'title must not be empty');
  }
  if (trimmed.length > MAX_TITLE_LENGTH) {
    throw new HttpError(400, `title must be at most ${MAX_TITLE_LENGTH} characters`);
  }
  return trimmed;
}

function requireId(event) {
  const id = event.pathParameters && event.pathParameters.id;
  if (!id || typeof id !== 'string' || id.length > 64) {
    throw new HttpError(400, 'A valid todo id is required');
  }
  return id;
}

async function listTodos() {
  const items = [];
  let ExclusiveStartKey;
  do {
    const page = await ddb.send(new ScanCommand({ TableName: tableName(), ExclusiveStartKey }));
    items.push(...(page.Items || []));
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  items.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  return response(200, items);
}

async function createTodo(event) {
  const body = parseBody(event);
  const now = new Date().toISOString();
  const item = {
    id: randomUUID(),
    title: validateTitle(body.title),
    completed: false,
    createdAt: now,
    updatedAt: now,
  };
  await ddb.send(new PutCommand({ TableName: tableName(), Item: item }));
  return response(201, item);
}

async function updateTodo(event) {
  const id = requireId(event);
  const body = parseBody(event);

  const names = { '#updatedAt': 'updatedAt' };
  const values = { ':updatedAt': new Date().toISOString() };
  const sets = ['#updatedAt = :updatedAt'];

  if (body.title !== undefined) {
    names['#title'] = 'title';
    values[':title'] = validateTitle(body.title);
    sets.push('#title = :title');
  }
  if (body.completed !== undefined) {
    if (typeof body.completed !== 'boolean') {
      throw new HttpError(400, 'completed must be a boolean');
    }
    names['#completed'] = 'completed';
    values[':completed'] = body.completed;
    sets.push('#completed = :completed');
  }
  if (sets.length === 1) {
    throw new HttpError(400, 'Provide at least one of: title, completed');
  }

  try {
    const result = await ddb.send(
      new UpdateCommand({
        TableName: tableName(),
        Key: { id },
        UpdateExpression: `SET ${sets.join(', ')}`,
        ConditionExpression: 'attribute_exists(id)',
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ReturnValues: 'ALL_NEW',
      }),
    );
    return response(200, result.Attributes);
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') {
      throw new HttpError(404, 'Todo not found');
    }
    throw err;
  }
}

async function deleteTodo(event) {
  const id = requireId(event);
  try {
    await ddb.send(
      new DeleteCommand({
        TableName: tableName(),
        Key: { id },
        ConditionExpression: 'attribute_exists(id)',
      }),
    );
    return response(204);
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') {
      throw new HttpError(404, 'Todo not found');
    }
    throw err;
  }
}

const routes = {
  'GET /api/todos': listTodos,
  'POST /api/todos': createTodo,
  'PUT /api/todos/{id}': updateTodo,
  'DELETE /api/todos/{id}': deleteTodo,
  'GET /': serveStatic,
  'GET /{proxy+}': serveStatic,
};

exports.handler = async (event) => {
  const route = routes[event && event.routeKey];
  try {
    if (!route) {
      throw new HttpError(404, 'Route not found');
    }
    return await route(event);
  } catch (err) {
    if (err instanceof HttpError) {
      return response(err.statusCode, { message: err.message });
    }
    console.error('Unhandled error', err);
    return response(500, { message: 'Internal server error' });
  }
};
